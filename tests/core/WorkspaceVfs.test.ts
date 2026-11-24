import { describe, expect, it } from 'vitest';
import {
  applyStageStarterFiles,
  createDefaultBuildConfiguration,
} from '../../src/core/build/BuildConfig';
import { WorkspaceVfs, VfsError } from '../../src/core/vfs/WorkspaceVfs';

describe('WorkspaceVfs', () => {
  it('merges read-only system overlay files and player writable files', () => {
    const vfs = new WorkspaceVfs({
      overlayFiles: {
        'system/crt0.s': '.globl _start\n',
        'system/include/stdint.h': 'typedef unsigned int uint32_t;\n',
      },
      playerFiles: [
        { path: 'src/main.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 1 },
      ],
    });

    const overlayFile = vfs.read('system/crt0.s');
    expect(overlayFile).toEqual({
      path: 'system/crt0.s',
      content: '.globl _start\n',
      readonly: true,
      mtimeSeq: 0,
    });

    const playerFile = vfs.read('src/main.c');
    expect(playerFile).toEqual({
      path: 'src/main.c',
      content: 'int main(void) { return 0; }\n',
      readonly: false,
      mtimeSeq: 1,
    });

    expect(vfs.list().map((f) => f.path)).toEqual([
      'src/main.c',
      'system/crt0.s',
      'system/include/stdint.h',
    ]);
  });

  it('rejects modifications to read-only overlay files', () => {
    const vfs = new WorkspaceVfs({
      overlayFiles: {
        'system/crt0.s': '.globl _start\n',
      },
    });

    expect(() => vfs.write('system/crt0.s', 'hacked')).toThrow(VfsError);
    expect(vfs.read('system/crt0.s')?.content).toBe('.globl _start\n');
  });

  it('rejects path traversal and absolute paths', () => {
    const vfs = new WorkspaceVfs();

    const badPaths = [
      '../secret.txt',
      'src/../../secret.txt',
      '/etc/passwd',
      'C:\\Windows\\System32\\cmd.exe',
      'D:/secret.c',
      './src/main.c',
      '',
      'src//main.c',
    ];

    for (const badPath of badPaths) {
      expect(() => vfs.read(badPath)).toThrow(VfsError);
      expect(() => vfs.write(badPath, 'x')).toThrow(VfsError);
    }
  });

  it('monotonically increments mtimeSeq on player file writes', () => {
    const vfs = new WorkspaceVfs({
      playerFiles: [
        { path: 'src/main.c', content: 'v1', mtimeSeq: 5 },
      ],
    });

    const first = vfs.write('src/main.c', 'v2');
    const second = vfs.write('src/main.c', 'v3');
    const third = vfs.write('src/other.c', 'o1');

    expect(first.mtimeSeq).toBe(6);
    expect(second.mtimeSeq).toBe(7);
    expect(third.mtimeSeq).toBe(8);
    expect(vfs.getPlayerFiles()).toEqual([
      { path: 'src/main.c', content: 'v3', mtimeSeq: 7 },
      { path: 'src/other.c', content: 'o1', mtimeSeq: 8 },
    ]);
  });

  it('seeds starter file non-destructively without overwriting existing player code', () => {
    const vfs = new WorkspaceVfs({
      playerFiles: [
        { path: 'src/main.c', content: '// player custom code', mtimeSeq: 3 },
      ],
    });

    expect(vfs.seedIfAbsent('src/main.c', '// starter code')).toBe(false);
    expect(vfs.read('src/main.c')?.content).toBe('// player custom code');
    expect(vfs.read('src/main.c')?.mtimeSeq).toBe(3);

    expect(vfs.seedIfAbsent('src/new_stub.c', '// new stub')).toBe(true);
    expect(vfs.read('src/new_stub.c')?.content).toBe('// new stub');
    expect(vfs.read('src/new_stub.c')?.mtimeSeq).toBe(4);
  });

  it('renames and deletes player files with monotonic mtimeSeq and protects overlay paths', () => {
    const vfs = new WorkspaceVfs({
      overlayFiles: {
        'system/crt0.s': '.globl _start\n',
      },
      playerFiles: [
        { path: 'src/main.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 2 },
        { path: 'include/hal.h', content: '#pragma once\n', mtimeSeq: 3 },
      ],
    });

    const renamed = vfs.rename('include/hal.h', 'include/hal_gpio.h');
    expect(renamed).toEqual({
      path: 'include/hal_gpio.h',
      content: '#pragma once\n',
      readonly: false,
      mtimeSeq: 4,
    });
    expect(vfs.read('include/hal.h')).toBeNull();
    expect(vfs.read('include/hal_gpio.h')?.content).toBe('#pragma once\n');

    expect(() => vfs.rename('system/crt0.s', 'src/crt0.s')).toThrow(VfsError);
    expect(() => vfs.rename('src/main.c', 'system/crt0.s')).toThrow(VfsError);
    expect(() => vfs.rename('src/missing.c', 'src/other.c')).toThrow(VfsError);
    expect(() => vfs.rename('src/main.c', 'include/hal_gpio.h')).toThrow(VfsError);

    expect(vfs.delete('include/hal_gpio.h')).toBe(true);
    expect(vfs.delete('include/hal_gpio.h')).toBe(false);
    expect(vfs.read('include/hal_gpio.h')).toBeNull();
    expect(() => vfs.delete('system/crt0.s')).toThrow(VfsError);
  });

  it('applies stage starter files additively without overwriting existing player files and registers new .c sources', () => {
    const existing = [
      { path: 'src/main.c', content: '// custom ch1 firmware', mtimeSeq: 5 },
      { path: 'src/prep_lab.c', content: '// already customized', mtimeSeq: 6 },
    ];
    const config = createDefaultBuildConfiguration(existing);
    const result = applyStageStarterFiles(existing, config, {
      'src/main.c': '// should never overwrite',
      'src/prep_lab.c': '// should never overwrite',
      'include/hal/board_defs.h': '// new header',
      'src/hal_status.c': '// new source',
    });

    expect(result.addedPaths).toEqual(['include/hal/board_defs.h', 'src/hal_status.c']);
    expect(result.playerFiles.find((f) => f.path === 'src/main.c')?.content).toBe(
      '// custom ch1 firmware',
    );
    expect(result.playerFiles.find((f) => f.path === 'src/prep_lab.c')?.content).toBe(
      '// already customized',
    );
    expect(result.playerFiles.find((f) => f.path === 'include/hal/board_defs.h')?.mtimeSeq).toBe(7);
    expect(result.playerFiles.find((f) => f.path === 'src/hal_status.c')?.mtimeSeq).toBe(8);
    expect(result.buildConfig.compileSources).toContain('src/hal_status.c');
    expect(result.buildConfig.linkObjects).toContain('build/src/hal_status.o');
  });
});
