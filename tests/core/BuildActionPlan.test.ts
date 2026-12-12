import { describe, expect, it } from 'vitest';
import {
  BuildEngine,
  type ToolchainActionPlan,
  type ToolchainRunner,
} from '../../src/core/build/BuildEngine';
import { createDefaultBuildConfiguration } from '../../src/core/build/BuildConfig';
import { PeripheralBus } from '../../src/core/simulation/Peripherals';
import { Rv32imCore } from '../../src/core/simulation/Rv32imCore';
import { SYSTEM_OVERLAY_FILES } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';

describe('Build Action Plan Seam (BuildEngine -> ToolchainRunner)', () => {
  it('emits explicit compile and link action plans for visual build and verify harness', async () => {
    const capturedPlans: ToolchainActionPlan[] = [];
    const spyToolchain: ToolchainRunner = {
      async executePlan(plan) {
        capturedPlans.push(plan);
        return { ok: false, failedStage: 'compile', rawLog: 'spy stop' };
      },
    };

    const engine = new BuildEngine(spyToolchain);
    const vfs = new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [
        { path: 'src/main.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 1 },
        { path: 'src/hal.c', content: 'int hal_init(void) { return 1; }\n', mtimeSeq: 1 },
      ],
    });

    const cfg = {
      ...createDefaultBuildConfiguration([{ path: 'src/main.c' }, { path: 'src/hal.c' }]),
      includeDirs: ['include'],
      defines: ['USE_HAL=1'],
      optLevel: '-O2' as const,
      wall: true,
    };

    await engine.build(vfs, cfg);
    expect(capturedPlans).toHaveLength(1);

    const buildPlan = capturedPlans[0];
    expect(buildPlan.syntaxCheckSteps ?? []).toHaveLength(0);
    expect(buildPlan.compileSteps).toHaveLength(3);
    expect(buildPlan.compileSteps[0]).toMatchObject({
      sourcePath: 'src/hal.c',
      objectPath: 'build/src/hal.o',
      preprocessedPath: 'build/src/hal.i',
      collectObject: true,
    });
    expect(buildPlan.compileSteps[0].compileArgs).toEqual(
      expect.arrayContaining(['-O2', '-Wall', '-I', 'include', '-DUSE_HAL=1']),
    );
    expect(buildPlan.compileSteps[2]).toMatchObject({
      sourcePath: 'system/crt0.s',
      objectPath: 'build/crt0.o',
      collectObject: false,
    });
    expect(buildPlan.compileSteps[2].preprocessedPath).toBeUndefined();
    expect(buildPlan.linkStep).toEqual({
      linkerScriptPath: 'system/linker.ld',
      objectPaths: ['build/crt0.o', 'build/src/hal.o', 'build/src/main.o'],
      entrySymbol: '_start',
      outputElfPath: 'build/firmware.elf',
      linkBuiltinsRuntime: true,
    });

    await engine.buildVerify(vfs, '1-1', {
      ...createDefaultBuildConfiguration([{ path: 'src/main.c' }]),
    });
    expect(capturedPlans).toHaveLength(2);

    const verifyPlan = capturedPlans[1];
    expect(verifyPlan.syntaxCheckSteps).toHaveLength(1);
    expect(verifyPlan.syntaxCheckSteps?.[0].args).toEqual(
      expect.arrayContaining(['-include', 'system/verify_contract_1_1_bitmask.h', '-fsyntax-only', 'src/main.c']),
    );
    expect(verifyPlan.cachedObjectsByPath).toEqual({});
    expect(verifyPlan.compileSteps.map((s) => s.objectPath)).toEqual([
      'build/src/main.o',
      'build/crt0_verify.o',
      'build/verify_harness.o',
    ]);
    expect(verifyPlan.linkStep).toEqual({
      linkerScriptPath: 'system/linker.ld',
      objectPaths: ['build/crt0_verify.o', 'build/src/main.o', 'build/verify_harness.o'],
      entrySymbol: '__verify_main',
      outputElfPath: 'build/verify.elf',
      linkBuiltinsRuntime: true,
    });
  });

  it('preserves custom .o paths and per-target flags in Stage 4 Makefile and executes linked ELF', async () => {
    const makefile = [
      'CC = clang',
      'LD = ld.lld',
      'OBJS = build/gpio.o build/custom_dir/fpu_math.o',
      '',
      'all: build/firmware.elf',
      '',
      'build/gpio.o: src/gpio.c',
      '\t$(CC) -O0 -DFOO=1 -c $< -o $@',
      '',
      'build/custom_dir/fpu_math.o: src/fpu_math.c',
      '\t$(CC) -O2 -DFOO=2 -march=rv32imf -c $< -o $@',
      '',
      'build/firmware.elf: $(OBJS)',
      '\t$(LD) -T system/linker.ld build/crt0.o $^ -o $@',
      '',
    ].join('\n');

    const vfs = new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [
        {
          path: 'src/gpio.c',
          content: [
            'extern float compute_fpu(float x);',
            'volatile int g_gpio_foo = FOO;',
            'volatile float g_fpu_out = 0.0f;',
            'int main(void) {',
            '  g_fpu_out = compute_fpu(3.0f);',
            '  return g_gpio_foo == 1 ? (int)g_fpu_out : -1;',
            '}',
            '',
          ].join('\n'),
          mtimeSeq: 1,
        },
        {
          path: 'src/fpu_math.c',
          content: [
            'float compute_fpu(float x) {',
            '  return x * (float)FOO;',
            '}',
            '',
          ].join('\n'),
          mtimeSeq: 1,
        },
        { path: 'Makefile', content: makefile, mtimeSeq: 1 },
      ],
    });

    // 1. Verify per-target action plan without global flag flattening
    const capturedPlans: ToolchainActionPlan[] = [];
    const spyEngine = new BuildEngine({
      async executePlan(plan) {
        capturedPlans.push(plan);
        return { ok: false, failedStage: 'compile', rawLog: 'spy stop' };
      },
    });
    await spyEngine.buildFromMakefile(vfs);
    expect(capturedPlans).toHaveLength(1);
    const makePlan = capturedPlans[0];
    expect(makePlan.compileSteps).toHaveLength(3);
    expect(makePlan.compileSteps[0].objectPath).toBe('build/gpio.o');
    expect(makePlan.compileSteps[0].compileArgs).toContain('-DFOO=1');
    expect(makePlan.compileSteps[0].compileArgs).not.toContain('-DFOO=2');
    expect(makePlan.compileSteps[0].compileArgs).toContain('-march=rv32im');
    expect(makePlan.compileSteps[1].objectPath).toBe('build/custom_dir/fpu_math.o');
    expect(makePlan.compileSteps[1].compileArgs).toContain('-DFOO=2');
    expect(makePlan.compileSteps[1].compileArgs).toContain('-O2');
    expect(makePlan.compileSteps[1].compileArgs).toContain('-march=rv32imf');
    expect(makePlan.compileSteps[1].compileArgs).not.toContain('-DFOO=1');
    expect(makePlan.compileSteps[2].compileArgs).toContain('-march=rv32imf');

    // 2. Verify real native clang + ld.lld build and ELF execution on Rv32imCore
    const realEngine = new BuildEngine(new NativeCompilerToolchain());
    const result = await realEngine.buildFromMakefile(vfs);
    if (!result.ok) {
      throw new Error(`Expected custom Makefile build ok, got (${result.failedStage}): ${result.rawLog}`);
    }

    expect(Object.keys(result.objectsByPath ?? {})).toEqual(
      expect.arrayContaining(['build/gpio.o', 'build/custom_dir/fpu_math.o']),
    );
    expect(result.objectSymbolsByPath['build/gpio.o'].some((s) => s.name === 'main' && s.kind === 'T')).toBe(true);
    expect(result.objectSymbolsByPath['build/custom_dir/fpu_math.o'].some((s) => s.name === 'compute_fpu' && s.kind === 'T')).toBe(true);

    const bus = new PeripheralBus();
    const core = new Rv32imCore(bus);
    core.clearMemory();
    for (const seg of result.elf.segments) {
      core.loadSegment(seg.paddr, seg.data);
    }
    core.reset(result.elf.entryPoint);
    for (let i = 0; i < 50_000 && !core.halted; i++) {
      const step = core.step(1);
      if (step.status === 'fault') {
        throw new Error(`CPU fault: ${core.faultKind} at pc=0x${core.faultPc.toString(16)}`);
      }
    }
    expect(core.halted).toBe(true);
    // x10 (a0) holds main() return value: FOO=1 in gpio.c, compute_fpu(3.0f) = 3.0f * 2 = 6
    expect(core.regs[10]).toBe(6);
  });

  it('maintains Cached/Rebuilt incremental status and Stale .o behavior on custom .o target paths', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const staleMakefile = [
      'CC = clang',
      'LD = ld.lld',
      'OBJS = build/gpio.o build/helper.o',
      '',
      'all: build/firmware.elf',
      '',
      'build/gpio.o: src/main.c',
      '\t$(CC) -I include -c $< -o $@',
      '',
      'build/helper.o: src/helper.c',
      '\t$(CC) -I include -c $< -o $@',
      '',
      'build/firmware.elf: $(OBJS)',
      '\t$(LD) -T system/linker.ld build/crt0.o $^ -o $@',
      '',
    ].join('\n');

    const vfs = new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [
        { path: 'include/defs.h', content: '#define VAL 10\n', mtimeSeq: 1 },
        { path: 'src/main.c', content: '#include "defs.h"\nextern int helper(void);\nint main(void) { return VAL + helper(); }\n', mtimeSeq: 1 },
        { path: 'src/helper.c', content: 'int helper(void) { return 5; }\n', mtimeSeq: 1 },
        { path: 'Makefile', content: staleMakefile, mtimeSeq: 1 },
      ],
    });

    const cache = { targets: {} };
    const build1 = await engine.buildFromMakefile(vfs, { cache });
    expect(build1.ok).toBe(true);
    if (!build1.ok) return;
    expect(build1.targetStatuses?.['build/gpio.o']).toBe('Rebuilt');
    expect(build1.targetStatuses?.['build/helper.o']).toBe('Rebuilt');
    const origGpioObj = build1.objectsByPath?.['build/gpio.o'];
    expect(origGpioObj?.byteLength).toBeGreaterThan(0);

    // Edit header WITHOUT listing include/defs.h as prerequisite -> Stale .o (Cached!)
    vfs.write('include/defs.h', '#define VAL 20\n');
    const build2 = await engine.buildFromMakefile(vfs, { cache });
    expect(build2.ok).toBe(true);
    if (!build2.ok) return;
    expect(build2.targetStatuses?.['build/gpio.o']).toBe('Cached');
    expect(build2.targetStatuses?.['build/helper.o']).toBe('Cached');
    expect(build2.targetStatuses?.['build/firmware.elf']).toBe('Cached');
    expect(build2.objectsByPath?.['build/gpio.o']).toEqual(origGpioObj);

    // Add include/defs.h prerequisite to build/gpio.o -> build/gpio.o Rebuilt, build/helper.o Cached
    const fixedMakefile = staleMakefile.replace(
      'build/gpio.o: src/main.c',
      'build/gpio.o: src/main.c include/defs.h',
    );
    vfs.write('Makefile', fixedMakefile);
    const build3 = await engine.buildFromMakefile(vfs, { cache });
    expect(build3.ok).toBe(true);
    if (!build3.ok) return;
    expect(build3.targetStatuses?.['build/gpio.o']).toBe('Rebuilt');
    expect(build3.targetStatuses?.['build/helper.o']).toBe('Cached');
    expect(build3.targetStatuses?.['build/firmware.elf']).toBe('Rebuilt');
  });

  it('blocks path traversal attempts in executePlan and Makefile -I flags via validateVfsPath', async () => {
    const toolchain = new NativeCompilerToolchain();
    const baseFiles = {
      ...SYSTEM_OVERLAY_FILES,
      'src/main.c': 'int main(void) { return 0; }\n',
    };
    const baseLink = {
      linkerScriptPath: 'system/linker.ld',
      objectPaths: ['build/crt0.o', 'build/src/main.o'],
      entrySymbol: '_start',
      outputElfPath: 'build/firmware.elf',
      linkBuiltinsRuntime: true,
    };

    await expect(
      toolchain.executePlan({
        files: { ...baseFiles, '../escape.c': 'int x;' },
        compileSteps: [],
        linkStep: baseLink,
      }),
    ).rejects.toThrow(/Invalid VFS path/);

    await expect(
      toolchain.executePlan({
        files: baseFiles,
        cachedObjectsByPath: { '../escape.o': new Uint8Array([1, 2]) },
        compileSteps: [],
        linkStep: baseLink,
      }),
    ).rejects.toThrow(/Invalid VFS path/);

    await expect(
      toolchain.executePlan({
        files: baseFiles,
        compileSteps: [
          { sourcePath: 'src/main.c', objectPath: '../escape.o', compileArgs: ['-c'] },
        ],
        linkStep: baseLink,
      }),
    ).rejects.toThrow(/Invalid VFS path/);

    await expect(
      toolchain.executePlan({
        files: baseFiles,
        compileSteps: [
          {
            sourcePath: 'src/main.c',
            objectPath: 'build/src/main.o',
            preprocessedPath: '../escape.i',
            compileArgs: [],
          },
        ],
        linkStep: baseLink,
      }),
    ).rejects.toThrow(/Invalid VFS path/);

    await expect(
      toolchain.executePlan({
        files: baseFiles,
        syntaxCheckSteps: [{ pathsToValidate: ['../escape.h'], args: ['-fsyntax-only'] }],
        compileSteps: [],
        linkStep: baseLink,
      }),
    ).rejects.toThrow(/Invalid VFS path/);

    await expect(
      toolchain.executePlan({
        files: baseFiles,
        compileSteps: [],
        linkStep: { ...baseLink, outputElfPath: '/abs/escape.elf' },
      }),
    ).rejects.toThrow(/Invalid VFS path/);

    const engine = new BuildEngine(toolchain);
    const badIncludeVfs = new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [
        { path: 'src/main.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 1 },
        {
          path: 'Makefile',
          content: [
            'all: build/firmware.elf',
            'build/src/main.o: src/main.c',
            '\tclang -I ../secret -c $< -o $@',
            'build/firmware.elf: build/src/main.o',
            '\tld.lld -T system/linker.ld build/crt0.o $^ -o $@',
          ].join('\n'),
          mtimeSeq: 1,
        },
      ],
    });
    await expect(engine.buildFromMakefile(badIncludeVfs)).rejects.toThrow(/Invalid VFS path/);
  });

  it('returns only path-keyed artifact maps from NativeCompilerToolchain.executePlan without legacy singular fields', async () => {
    const toolchain = new NativeCompilerToolchain();
    const output = await toolchain.runBuildPipeline({
      files: {
        ...SYSTEM_OVERLAY_FILES,
        'src/main.c': 'int main(void) { return 0; }\n',
      },
      entrySourcePath: 'src/main.c',
      crt0Path: 'system/crt0.s',
      linkerScriptPath: 'system/linker.ld',
      includeDir: 'system/include',
      targetFlags: ['--target=riscv32-unknown-elf', '-march=rv32im', '-mabi=ilp32', '-ffreestanding', '-nostdlib'],
      extraFlags: ['-O0'],
    });

    expect(output.ok).toBe(true);
    expect('objectBytes' in output).toBe(false);
    expect('preprocessedSource' in output).toBe(false);
    expect(output.preprocessedByFile?.['src/main.c']).toContain('int main(void)');
    expect(output.objectsByPath?.['build/src/main.o']?.byteLength).toBeGreaterThan(0);
  });
});
