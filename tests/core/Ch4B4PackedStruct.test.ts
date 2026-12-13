import { describe, expect, it } from 'vitest';
import { applyStageStarterFiles, ensureStage4Makefile } from '../../src/core/build/BuildConfig';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import {
  getAllRegressionStageIds,
  getRegressionGroupStageIds,
  getStagePolicy,
} from '../../src/core/curriculum/stagePolicyCatalog';
import { isBonusStageId } from '../../src/core/curriculum/techTreeLayout';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import { VerificationRunner } from '../../src/core/simulation/VerificationRunner';
import { getSystemOverlayFilesForStage } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { createCh4DbcGoldenProject } from '../fixtures/ch4GoldenFirmware';
import { buildGoldenFixtureForStage } from '../fixtures/goldenStageFixtures';

describe('Bonus Stage B4: Packed Structs & Unaligned Access Traps (M6-04)', () => {
  it('registers b4 as a ch4 bonus stage excluded from ch4-cert and cumulative regression', () => {
    const policy = getStagePolicy('b4');
    expect(policy.isKnown).toBe(true);
    expect(policy.category).toBe('bonus');
    expect(policy.chapterId).toBe('ch4');
    expect(policy.regressionGroup).toBeNull();
    expect(policy.requiredLinkSource).toBe('src/b4_packed_lab.c');

    expect(isBonusStageId('b4')).toBe(true);
    expect(getRegressionGroupStageIds('ch4')).not.toContain('b4');
    expect(getAllRegressionStageIds()).not.toContain('b4');

    const registry = new CurriculumRegistry();
    expect(registry.getPlayableStageIds()).toContain('b4');
    const b4Stage = registry.getStage('b4')!;
    expect(b4Stage).toBeDefined();
    expect(b4Stage.defaultManualSectionId).toBe('c-packed-unaligned-guide');
    expect(registry.getHints('b4')).toHaveLength(3);

    const after42 = registry.withUnlockedDefaults({
      'ch3-cert': { status: 'cleared' },
      '4-1': { status: 'cleared' },
      '4-2': { status: 'cleared' },
    });
    expect(after42.b4).toEqual({ status: 'not_started' });
    const tree = registry.getTechTree(after42);
    const ch4 = tree.chapters.find((c) => c.id === 'ch4')!;
    expect(ch4.nodes.find((n) => n.id === 'b4')?.status).toBe('active');
    expect(ch4.nodes.find((n) => n.id === 'ch4-cert')?.requires).not.toContain('b4');
  });

  it('triggers unaligned_access HardFault on starter unaligned pointer cast and passes with golden B4 fix', async () => {
    const registry = new CurriculumRegistry();
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();

    // 1. Starter b4_packed_lab.c (unaligned uint16_t* cast) must fail with HardFault
    const base = createCh4DbcGoldenProject();
    const b4Stage = registry.getStage('b4')!;
    const starterApplied = applyStageStarterFiles(
      base.playerFiles,
      base.buildConfig,
      b4Stage.starterFiles,
    );
    const starterWithMain = starterApplied.playerFiles.map((f) =>
      f.path === 'src/main.c'
        ? {
            ...f,
            content: `#include "b4_packed_lab.h"\n${f.content.replace(
              'dbc_decode_bms_status(rx_bytes, &bms);',
              `dbc_decode_bms_status(rx_bytes, &bms);
      {
        B4DecodedFrame f;
        b4_extract_unaligned(&rx_bytes[3], &f);
        bms.pack_voltage_01v = f.evse_max_v_01v;
      }`,
            )}`,
          }
        : f,
    );
    const badMakefile = starterWithMain.map((f) =>
      f.path === 'Makefile'
        ? {
            ...f,
            content: f.content.replace(/^(OBJS\s*:=.*)$/m, '$1 build/src/b4_packed_lab.o'),
            mtimeSeq: f.mtimeSeq + 1,
          }
        : f,
    );
    const badVfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('b4'),
      playerFiles: ensureStage4Makefile(badMakefile, 'b4', starterApplied.buildConfig).playerFiles,
    });
    const badBuild = await engine.buildVerify(badVfs, 'b4');
    expect(badBuild.ok ? '' : badBuild.rawLog).toBe('');
    if (!badBuild.ok) return;

    const badVerify = runner.runStage(new SimulationSession(), badBuild.elf, 'b4');
    expect(badVerify.passed).toBe(false);
    expect(badVerify.haltReason).toBe('hard_fault');

    // 2. Golden B4 fixture passes cleanly with 0 HardFaults
    const golden = buildGoldenFixtureForStage('b4', registry);
    const goldenVfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('b4'),
      playerFiles: golden.playerFiles,
    });
    const goldenBuild = await engine.buildVerify(goldenVfs, 'b4');
    expect(goldenBuild.ok ? '' : goldenBuild.rawLog).toBe('');
    if (!goldenBuild.ok) return;

    const goldenVerify = runner.runStage(new SimulationSession(), goldenBuild.elf, 'b4');
    expect(goldenVerify.failureDiagnostic?.message ?? '').toBe('');
    expect(goldenVerify.passed).toBe(true);

    // 3. No-op b4_extract_unaligned fails verification because extracted fields are used in 0x220
    const noopFiles = golden.playerFiles.map((f) =>
      f.path === 'src/b4_packed_lab.c'
        ? {
            ...f,
            content: `#include "b4_packed_lab.h"
void b4_extract_unaligned(const uint8_t *rx_buf_at_offset1, B4DecodedFrame *out) {
  (void)rx_buf_at_offset1;
  out->charge_mode = 0u;
  out->evse_max_v_01v = 0u;
  out->evse_max_i_01a = 0u;
}
`,
            mtimeSeq: f.mtimeSeq + 1,
          }
        : f,
    );
    const noopVfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('b4'),
      playerFiles: noopFiles,
    });
    const noopBuild = await engine.buildVerify(noopVfs, 'b4');
    expect(noopBuild.ok ? '' : noopBuild.rawLog).toBe('');
    if (!noopBuild.ok) return;
    expect(runner.runStage(new SimulationSession(), noopBuild.elf, 'b4').passed).toBe(false);
  }, 15_000);
});
