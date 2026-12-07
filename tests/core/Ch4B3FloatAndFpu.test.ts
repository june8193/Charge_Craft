import { describe, expect, it } from 'vitest';
import {
  applyStageStarterFiles,
  createDefaultBuildConfiguration,
  ensureStage4Makefile,
} from '../../src/core/build/BuildConfig';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import { VerificationRunner } from '../../src/core/simulation/VerificationRunner';
import { getSystemOverlayFilesForStage } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { createCh4GoldenProject } from '../fixtures/ch4GoldenFirmware';

function createB3TestVfs(options?: {
  march?: 'rv32im' | 'rv32imf';
  extraCflags?: string;
  filterSource?: string;
  omitB3FromMakefile?: boolean;
}) {
  const { playerFiles: baseFiles } = createCh4GoldenProject();
  const registry = new CurriculumRegistry();
  const b3Stage = registry.getStage('b3')!;
  const initialConfig = createDefaultBuildConfiguration(baseFiles);

  const injected = applyStageStarterFiles(
    baseFiles.map((f, idx) => ({ ...f, mtimeSeq: idx + 1 })),
    initialConfig,
    b3Stage.starterFiles,
  );

  const march = options?.march ?? 'rv32im';
  const extra = options?.extraCflags ? ` ${options.extraCflags}` : '';

  const files = injected.playerFiles.map((f) => {
    if (f.path === 'Makefile') {
      let content = f.content.replace(/-march=rv32im(?:f)?/, `-march=${march}${extra}`);
      if (!options?.omitB3FromMakefile) {
        content = content.replace(
          /^(OBJS\s*:=.*)$/m,
          '$1 build/src/b3_filter_lab.o',
        );
      }
      return { ...f, content, mtimeSeq: f.mtimeSeq + 10 };
    }
    if (f.path === 'src/b3_filter_lab.c' && options?.filterSource !== undefined) {
      return { ...f, content: options.filterSource, mtimeSeq: f.mtimeSeq + 10 };
    }
    return f;
  });

  const ensured = ensureStage4Makefile(files, 'b3', injected.buildConfig);
  return {
    vfs: new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('b3'),
      playerFiles: ensured.playerFiles,
    }),
    injected,
    baseFiles,
  };
}

describe('Ch 4 Bonus Stage B3 — Single-Precision FPU vs Soft-Float & double promotion', () => {
  it('non-destructively injects b3_filter_lab starter files without overwriting main.c', () => {
    const { injected, baseFiles } = createB3TestVfs();
    const origMain = baseFiles.find((f) => f.path === 'src/main.c')?.content;
    const afterMain = injected.playerFiles.find((f) => f.path === 'src/main.c')?.content;
    expect(afterMain).toBe(origMain);
    expect(injected.addedPaths).toContain('include/b3_filter_lab.h');
    expect(injected.addedPaths).toContain('src/b3_filter_lab.c');
  });

  it('rejects Verify if Makefile omits build/src/b3_filter_lab.o', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const { vfs } = createB3TestVfs({ omitB3FromMakefile: true });
    const buildRes = await engine.buildVerify(vfs, 'b3');
    expect(buildRes.ok).toBe(false);
    if (!buildRes.ok) {
      expect(buildRes.failedStage).toBe('makefile');
      expect(buildRes.rawLog).toContain('b3_filter_lab');
    }
  });

  it('fails Verify under -march=rv32im (FPU OFF Soft-Float) due to cycle budget exceeded', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const { vfs } = createB3TestVfs({ march: 'rv32im' });

    const buildRes = await engine.buildVerify(vfs, 'b3');
    expect(buildRes.ok).toBe(true);
    if (!buildRes.ok) return;

    const verifyRes = runner.runStage(new SimulationSession(), buildRes.elf, 'b3');
    expect(verifyRes.passed).toBe(false);
    expect(verifyRes.failedScenarioId).toBe(2);
  });

  it('fails Verify under -march=rv32imf when double literals (0.85) remain due to Soft-Float fallback', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const { vfs } = createB3TestVfs({
      march: 'rv32imf',
      extraCflags: '-Wdouble-promotion',
    });

    const buildRes = await engine.buildVerify(vfs, 'b3');
    expect(buildRes.ok).toBe(true);
    if (!buildRes.ok) return;

    // -Wdouble-promotion should warn on the starter double literals
    expect(buildRes.diagnostics?.some((d) => d.severity === 'warning')).toBe(true);

    const verifyRes = runner.runStage(new SimulationSession(), buildRes.elf, 'b3');
    expect(verifyRes.passed).toBe(false);
    expect(verifyRes.failedScenarioId).toBe(2);
  });

  it('passes Verify under -march=rv32imf when all literals use float f suffix', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const floatSource = [
      '#include "b3_filter_lab.h"',
      'void b3_filter_init(B3FilterState *state, float init_current_a, float init_temp_c) {',
      '  state->current_a = init_current_a;',
      '  state->temp_c = init_temp_c;',
      '}',
      'void b3_filter_step(B3FilterState *state, uint16_t raw_current_adc, uint16_t raw_temp_adc) {',
      '  float meas_current = (float)raw_current_adc * 0.02f;',
      '  float meas_temp = ((float)raw_temp_adc - 500.0f) * 0.05f;',
      '  state->current_a = state->current_a * 0.85f + meas_current * 0.15f;',
      '  state->temp_c = state->temp_c * 0.85f + meas_temp * 0.15f;',
      '}',
    ].join('\n');

    const { vfs } = createB3TestVfs({
      march: 'rv32imf',
      extraCflags: '-Wdouble-promotion',
      filterSource: floatSource,
    });

    const buildRes = await engine.buildVerify(vfs, 'b3');
    expect(buildRes.ok).toBe(true);
    if (!buildRes.ok) return;
    expect((buildRes.diagnostics ?? []).filter((d) => d.severity === 'warning')).toHaveLength(0);

    const verifyRes = runner.runStage(new SimulationSession(), buildRes.elf, 'b3');
    expect(verifyRes.failureDiagnostic).toBeNull();
    expect(verifyRes.passed).toBe(true);
  });

  it('passes Verify with fixed-point integer optimization even under -march=rv32im', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const fixedPointSource = [
      '#include "b3_filter_lab.h"',
      'static int32_t s_cur_ma = 0;',
      'static int32_t s_temp_mc = 25000;',
      'void b3_filter_init(B3FilterState *state, float init_current_a, float init_temp_c) {',
      '  s_cur_ma = (int32_t)(init_current_a * 1000.0f);',
      '  s_temp_mc = (int32_t)(init_temp_c * 1000.0f);',
      '  state->current_a = init_current_a;',
      '  state->temp_c = init_temp_c;',
      '}',
      'void b3_filter_step(B3FilterState *state, uint16_t raw_current_adc, uint16_t raw_temp_adc) {',
      '  int32_t meas_ma = (int32_t)raw_current_adc * 20;',
      '  int32_t meas_mc = ((int32_t)raw_temp_adc - 500) * 50;',
      '  s_cur_ma = (s_cur_ma * 85 + meas_ma * 15) / 100;',
      '  s_temp_mc = (s_temp_mc * 85 + meas_mc * 15) / 100;',
      '  state->current_a = (float)s_cur_ma * 0.001f;',
      '  state->temp_c = (float)s_temp_mc * 0.001f;',
      '}',
    ].join('\n');

    const { vfs } = createB3TestVfs({
      march: 'rv32im',
      filterSource: fixedPointSource,
    });

    const buildRes = await engine.buildVerify(vfs, 'b3');
    expect(buildRes.ok).toBe(true);
    if (!buildRes.ok) return;

    const verifyRes = runner.runStage(new SimulationSession(), buildRes.elf, 'b3');
    expect(verifyRes.failureDiagnostic).toBeNull();
    expect(verifyRes.passed).toBe(true);
  });

  it('keeps Sandbox Makefile build working for player main.c without modification', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const { vfs } = createB3TestVfs({ march: 'rv32imf' });
    const sandboxRes = await engine.buildFromMakefile(vfs);
    expect(sandboxRes.ok).toBe(true);
  });
});
