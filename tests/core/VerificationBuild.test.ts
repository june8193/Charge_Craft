import { describe, expect, it } from 'vitest';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { STAGE_1_1_STARTER_MAIN_C, SYSTEM_OVERLAY_FILES } from '../../src/core/starter/starterFiles';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';

describe('BuildEngine.buildVerify (Stage 1-2 Harness Link)', () => {
  const toolchain = new NativeCompilerToolchain();
  const engine = new BuildEngine(toolchain);

  function createVfs(mainC: string): WorkspaceVfs {
    return new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [{ path: 'src/main.c', content: mainC, mtimeSeq: 1 }],
    });
  }

  it('links cached main.o + verify_harness_1_1.o + crt0_verify.o via ld.lld -e __verify_main without modifying src/main.c', async () => {
    const vfs = createVfs(STAGE_1_1_STARTER_MAIN_C);
    const beforeSource = vfs.read('src/main.c')?.content;

    const normalBuild = await engine.build(vfs);
    expect(normalBuild.ok).toBe(true);
    if (!normalBuild.ok) return;

    const verifyBuild = await engine.buildVerify(vfs, '1-2', normalBuild.objectBytes);
    if (!verifyBuild.ok) {
      throw new Error(`Expected verify build success, got (${verifyBuild.failedStage}): ${verifyBuild.rawLog}`);
    }

    expect(vfs.read('src/main.c')?.content).toBe(beforeSource);
    const verifyEntrySym = verifyBuild.elf.symbols.find((s) => s.name === '__verify_main');
    expect(verifyEntrySym).toBeDefined();
    expect(verifyBuild.elf.entryPoint).toBe(verifyEntrySym?.address);
    // Player's main() is present in main.o without symbol conflict
    expect(verifyBuild.elf.symbols.some((s) => s.name === 'main')).toBe(true);
  });

  it('catches function signature mismatch via real Clang diagnostics', async () => {
    const mismatched = `#include <stdint.h>
#include <stdbool.h>
void gpio_init_outputs(void) {}
void gpio_set_status_led(int a, int b) { (void)a; (void)b; }
void gpio_set_fault_led(bool on) { (void)on; }
void gpio_set_contactor_coil(bool on) { (void)on; }
int main(void) { return 0; }
`;
    const vfs = createVfs(mismatched);
    const verifyBuild = await engine.buildVerify(vfs, '1-2');

    expect(verifyBuild.ok).toBe(false);
    if (verifyBuild.ok) return;

    expect(verifyBuild.failedStage).toBe('compile');
    expect(verifyBuild.diagnostics[0]).toMatchObject({
      stage: 'compile',
      file: 'src/main.c',
      line: 4,
    });
    expect(verifyBuild.rawLog.toLowerCase()).toContain('conflicting types');
  });

  it('catches missing required symbol via real LLD diagnostics', async () => {
    const missingSymbol = `#include <stdint.h>
#include <stdbool.h>
void gpio_init_outputs(void) {}
void gpio_set_status_led(bool on) { (void)on; }
void gpio_set_contactor_coil(bool on) { (void)on; }
int main(void) { return 0; }
`;
    const vfs = createVfs(missingSymbol);
    const verifyBuild = await engine.buildVerify(vfs, '1-2');

    expect(verifyBuild.ok).toBe(false);
    if (verifyBuild.ok) return;

    expect(verifyBuild.failedStage).toBe('link');
    expect(verifyBuild.diagnostics[0]).toMatchObject({
      stage: 'link',
      manualSectionId: 'linker-symbols',
    });
    expect(verifyBuild.rawLog).toContain('gpio_set_fault_led');
  });

  it('passes player includeDirs (-I include) when compiling the verification harness', async () => {
    const out = await toolchain.runVerifyPipeline({
      files: {
        ...SYSTEM_OVERLAY_FILES,
        'include/bit_utils.h': '#ifndef BIT_UTILS_H\n#define BIT_UTILS_H\nstatic inline int test_helper(void) { return 42; }\n#endif\n',
        'src/main.c': '#include "bit_utils.h"\nint main(void) { return test_helper(); }\n',
        'system/verify_harness_include_test.c': '#include "bit_utils.h"\nextern void __verify_report(unsigned int s, unsigned int id, unsigned int e, unsigned int a);\nint verify_main(void) { __verify_report(test_helper() == 42 ? 0u : 1u, 1u, 42u, (unsigned int)test_helper()); return 0; }\n',
      },
      entrySourcePath: 'src/main.c',
      sourcePaths: ['src/main.c'],
      includeDirs: ['include'],
      crt0VerifyPath: 'system/crt0_verify.s',
      harnessSourcePath: 'system/verify_harness_include_test.c',
      contractHeaderPath: 'system/verify_contract_0_1.h',
      linkerScriptPath: 'system/linker.ld',
      includeDir: 'system/include',
      entrySymbol: '__verify_main',
      targetFlags: ['--target=riscv32-unknown-elf', '-march=rv32im', '-mabi=ilp32', '-ffreestanding', '-nostdlib', '-g', '-O0'],
    });
    if (!out.ok) {
      throw new Error(`Expected runVerifyPipeline ok, got (${out.failedStage}): ${out.rawLog}`);
    }
    expect(out.ok).toBe(true);
  });

  it('links soft-float runtime in verification pipeline when player code uses float and double', async () => {
    const out = await toolchain.runVerifyPipeline({
      files: {
        ...SYSTEM_OVERLAY_FILES,
        'src/main.c':
          'volatile float g_a = 1.5f, g_b = 2.5f;\nvolatile double g_d = 3.0;\nint main(void) { float x = g_a * g_b; return (int)(g_d + (double)x); }\n',
        'system/verify_harness_fp_test.c':
          'extern void __verify_report(unsigned int s, unsigned int id, unsigned int e, unsigned int a);\nint verify_main(void) { __verify_report(0u, 1u, 1u, 1u); return 0; }\n',
      },
      entrySourcePath: 'src/main.c',
      sourcePaths: ['src/main.c'],
      crt0VerifyPath: 'system/crt0_verify.s',
      harnessSourcePath: 'system/verify_harness_fp_test.c',
      contractHeaderPath: 'system/verify_contract_0_1.h',
      linkerScriptPath: 'system/linker.ld',
      includeDir: 'system/include',
      entrySymbol: '__verify_main',
      targetFlags: ['--target=riscv32-unknown-elf', '-march=rv32im', '-mabi=ilp32', '-ffreestanding', '-nostdlib', '-g', '-O0'],
    });
    expect(out.ok).toBe(true);
  });

  it('reports compile -> link progress phases for Ch 0-2 buildVerify', async () => {
    const vfs = createVfs(STAGE_1_1_STARTER_MAIN_C);
    const phases: string[] = [];

    const verifyBuild = await engine.buildVerify(vfs, '1-2', undefined, undefined, {
      onProgress: (phase) => phases.push(phase),
    });

    expect(verifyBuild.ok).toBe(true);
    expect(phases).toEqual(['compile', 'link']);
  });

  it('reports makefile -> compile -> link progress phases for Ch 3+ Makefile buildVerify and stops at makefile on invalid Makefile', async () => {
    const validMakefile = [
      'CC := clang',
      'LD := ld.lld',
      'CFLAGS := --target=riscv32-unknown-elf -march=rv32im -mabi=ilp32 -ffreestanding -nostdlib -g -O0 -Wall -Iinclude',
      'OBJS := build/src/main.o',
      'TARGET := build/firmware.elf',
      '.PHONY: all',
      'all: $(TARGET)',
      '$(TARGET): $(OBJS)',
      '\t$(LD) -T system/linker.ld build/crt0.o $^ -o $@',
      'build/%.o: %.c',
      '\t$(CC) $(CFLAGS) -c $< -o $@',
    ].join('\n');
    const validVfs = new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [
        { path: 'Makefile', content: validMakefile, mtimeSeq: 1 },
        { path: 'src/main.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 1 },
      ],
    });
    const okPhases: string[] = [];

    const okBuild = await engine.buildVerify(validVfs, '3-1', undefined, undefined, {
      onProgress: (phase) => okPhases.push(phase),
    });
    expect(okBuild.ok).toBe(true);
    expect(okPhases).toEqual(['makefile', 'compile', 'link']);

    const brokenVfs = createVfs('int main(void) { return 0; }\n');
    const failPhases: string[] = [];

    const failBuild = await engine.buildVerify(brokenVfs, '3-1', undefined, undefined, {
      onProgress: (phase) => failPhases.push(phase),
    });
    expect(failBuild.ok).toBe(false);
    expect(failPhases).toEqual(['makefile']);
  });
});
