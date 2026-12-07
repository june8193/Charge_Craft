import { describe, expect, it } from 'vitest';
import {
  createDefaultBuildConfiguration,
  createDefaultMakefile,
  generateReadOnlyMakefile,
  hasHwFpuMarchFlag,
  isSoftFloatHelperSymbol,
  normalizeBuildConfiguration,
} from '../../src/core/build/BuildConfig';
import { BuildEngine, type ToolchainRunner } from '../../src/core/build/BuildEngine';
import {
  evaluateIncrementalPlan,
  extractCompileFlagsFromCommand,
  parseMakefile,
  resolveMakePlan,
  type IncrementalBuildCache,
} from '../../src/core/build/MakeSubsetRunner';
import { SYSTEM_OVERLAY_FILES } from '../../src/core/starter/starterFiles';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';

describe('BuildConfig & MakeSubsetRunner — FPU & -Wdouble-promotion', () => {
  it('defaults useHwFpu and wDoublePromotion to false and normalizes persisted configs', () => {
    const def = createDefaultBuildConfiguration([{ path: 'src/main.c' }]);
    expect(def.useHwFpu).toBe(false);
    expect(def.wDoublePromotion).toBe(false);

    const normalized = normalizeBuildConfiguration({
      useHwFpu: true,
      wDoublePromotion: true,
    });
    expect(normalized.useHwFpu).toBe(true);
    expect(normalized.wDoublePromotion).toBe(true);

    const legacy = normalizeBuildConfiguration({ wall: true, optLevel: '-O2' });
    expect(legacy.useHwFpu).toBe(false);
    expect(legacy.wDoublePromotion).toBe(false);
  });

  it('serializes -march=rv32imf and -Wdouble-promotion into generated Makefiles', () => {
    const base = createDefaultBuildConfiguration([{ path: 'src/main.c' }]);
    const fpuConfig = { ...base, useHwFpu: true, wDoublePromotion: true };

    const preview = generateReadOnlyMakefile(fpuConfig);
    expect(preview).toContain('-march=rv32imf');
    expect(preview).not.toMatch(/-march=rv32im(?:\s|$)/);
    expect(preview).toContain('-Wdouble-promotion');

    const ssot = createDefaultMakefile(fpuConfig);
    expect(ssot).toContain('-march=rv32imf');
    expect(ssot).toContain('-Wdouble-promotion');
  });

  it('extracts -march=rv32imf and -Wdouble-promotion from Make recipes and invalidates incremental cache on flag change', () => {
    const makeWithFlags = (march: string, extra: string) =>
      [
        'CC := clang',
        'LD := ld.lld',
        `CFLAGS := --target=riscv32-unknown-elf ${march} -mabi=ilp32 -ffreestanding -nostdlib -g -O0 ${extra} -Iinclude`,
        'OBJS := build/src/main.o',
        'TARGET := build/firmware.elf',
        'all: $(TARGET)',
        '$(TARGET): $(OBJS)',
        '\t$(LD) -T system/linker.ld build/crt0.o $^ -o $@',
        'build/%.o: %.c',
        '\t$(CC) $(CFLAGS) -c $< -o $@',
      ].join('\n');

    const parsed1 = parseMakefile(makeWithFlags('-march=rv32im', ''));
    expect(parsed1.ok).toBe(true);
    if (!parsed1.ok) return;
    const plan1 = resolveMakePlan(parsed1.ast, { availableFiles: ['src/main.c'] });
    expect(plan1.ok).toBe(true);
    if (!plan1.ok) return;

    const seqs = { 'src/main.c': 1 };
    const mainStep1 = plan1.steps.find((s) => s.target === 'build/src/main.o')!;
    const elfStep1 = plan1.steps.find((s) => s.target === 'build/firmware.elf')!;
    const cache: IncrementalBuildCache = {
      targets: {
        'build/src/main.o': {
          bytes: new Uint8Array([1]),
          inputMtimeSeqs: { 'src/main.c': 1 },
          commands: mainStep1.commands,
        },
        'build/firmware.elf': {
          bytes: new Uint8Array([2]),
          inputMtimeSeqs: {},
          commands: elfStep1.commands,
        },
      },
    };

    expect(evaluateIncrementalPlan(plan1.steps, seqs, cache).statuses['build/src/main.o']).toBe('Cached');

    // Change -march=rv32im -> -march=rv32imf + -Wdouble-promotion
    const parsed2 = parseMakefile(makeWithFlags('-march=rv32imf', '-Wdouble-promotion'));
    expect(parsed2.ok).toBe(true);
    if (!parsed2.ok) return;
    const plan2 = resolveMakePlan(parsed2.ast, { availableFiles: ['src/main.c'] });
    expect(plan2.ok).toBe(true);
    if (!plan2.ok) return;

    const mainStep2 = plan2.steps.find((s) => s.target === 'build/src/main.o')!;
    const extracted = extractCompileFlagsFromCommand(mainStep2.commands[0]);
    expect(extracted.extraFlags).toContain('-march=rv32imf');
    expect(extracted.extraFlags).toContain('-Wdouble-promotion');

    const eval2 = evaluateIncrementalPlan(plan2.steps, seqs, cache);
    expect(eval2.statuses['build/src/main.o']).toBe('Rebuilt');
    expect(eval2.statuses['build/firmware.elf']).toBe('Rebuilt');
  });

  it('passes -march=rv32imf in targetFlags when useHwFpu is enabled', async () => {
    const capturedTargetFlags: string[][] = [];
    const capturedExtraFlags: string[][] = [];
    const mockToolchain: ToolchainRunner = {
      async runBuildPipeline(req) {
        capturedTargetFlags.push([...req.targetFlags]);
        capturedExtraFlags.push([...(req.extraFlags ?? [])]);
        return { ok: false, failedStage: 'compile', rawLog: 'mock stop' };
      },
      async runVerifyPipeline(req) {
        capturedTargetFlags.push([...req.targetFlags]);
        return { ok: false, failedStage: 'compile', rawLog: 'mock stop' };
      },
    };
    const engine = new BuildEngine(mockToolchain);
    const vfs = new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [{ path: 'src/main.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 1 }],
    });

    const cfg = {
      ...createDefaultBuildConfiguration([{ path: 'src/main.c' }]),
      useHwFpu: true,
      wDoublePromotion: true,
    };
    await engine.build(vfs, cfg);
    expect(capturedTargetFlags[0]).toContain('-march=rv32imf');
    expect(capturedTargetFlags[0]).not.toContain('-march=rv32im');
    expect(capturedExtraFlags[0]).toContain('-Wdouble-promotion');
  });

  it('captures -Wdouble-promotion warning diagnostics on successful real Clang/LLD build', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const vfs = new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [
        {
          path: 'src/main.c',
          content: 'volatile float g_out = 0.0f;\nint main(void) { float x = 1.0f; g_out = x * 0.85; return 0; }\n',
          mtimeSeq: 1,
        },
      ],
    });
    const cfg = {
      ...createDefaultBuildConfiguration([{ path: 'src/main.c' }]),
      useHwFpu: true,
      wDoublePromotion: true,
    };

    const result = await engine.build(vfs, cfg);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.rawLog).toContain('-Wdouble-promotion');
    expect(result.diagnostics?.length).toBeGreaterThanOrEqual(1);
    expect(result.diagnostics?.[0].severity).toBe('warning');
  });

  it('identifies all Soft-Float helper patterns including __floatsisf/__floatunsidf and respects -march=rv32imf -> -march=rv32im override', () => {
    expect(isSoftFloatHelperSymbol('__floatsisf')).toBe(true);
    expect(isSoftFloatHelperSymbol('__floatunsidf')).toBe(true);
    expect(isSoftFloatHelperSymbol('__fixsfsi')).toBe(true);
    expect(isSoftFloatHelperSymbol('__mulsf3')).toBe(true);
    expect(isSoftFloatHelperSymbol('__muldf3')).toBe(true);
    expect(isSoftFloatHelperSymbol('__extendsfdf2')).toBe(true);
    expect(isSoftFloatHelperSymbol('__mulsi3')).toBe(false);

    const extracted = extractCompileFlagsFromCommand(
      'clang -march=rv32imf -march=rv32im -c src/main.c -o build/src/main.o',
    );
    expect(extracted.extraFlags).toContain('-march=rv32imf');
    expect(extracted.extraFlags).toContain('-march=rv32im');
    expect(hasHwFpuMarchFlag(extracted.extraFlags)).toBe(false);
  });
});
