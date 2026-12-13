import { describe, expect, it } from 'vitest';
import {
  applyStageStarterFiles,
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
import { buildGoldenFixtureForStage } from '../fixtures/goldenStageFixtures';

describe('All 40 Stages Deterministic Golden Firmware E2E Regression Suite', () => {
  it('registers all 40 playable stages (35 main + b1~b5) and passes every single stage in one deterministic run', async () => {
    const registry = new CurriculumRegistry();
    const playableStages = registry.getPlayableStageIds();

    expect(playableStages).toHaveLength(40);
    expect(playableStages).toContain('0-1');
    expect(playableStages).toContain('1-1');
    expect(playableStages).toContain('b1');
    expect(playableStages).toContain('b2');
    expect(playableStages).toContain('b3');
    expect(playableStages).toContain('b4');
    expect(playableStages).toContain('b5');
    expect(playableStages).toContain('ch5-cert');
    expect(playableStages).toContain('ch6-cert');
    expect(playableStages).toContain('7-1');
    expect(playableStages).toContain('7-2');
    expect(playableStages).toContain('ch7-cert');
    expect(playableStages).toContain('8-1');
    expect(playableStages).toContain('8-2');
    expect(playableStages).toContain('8-3');
    expect(playableStages).toContain('ch8-cert');

    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();

    for (const stageId of playableStages) {
      const fixture = buildGoldenFixtureForStage(stageId, registry);
      const vfs = new WorkspaceVfs({
        overlayFiles: getSystemOverlayFilesForStage(stageId),
        playerFiles: fixture.playerFiles,
      });

      const buildResult = await engine.buildVerify(
        vfs,
        stageId,
        fixture.buildConfig,
      );
      expect(
        buildResult.ok,
        `Stage ${stageId} build failed: ${buildResult.ok ? '' : buildResult.rawLog}`,
      ).toBe(true);
      if (!buildResult.ok) continue;

      const verifyResult = runner.runStage(new SimulationSession(), buildResult.elf, stageId);
      expect(
        verifyResult.passed,
        `Stage ${stageId} verification failed: ${JSON.stringify(verifyResult.failureDiagnostic)}`,
      ).toBe(true);
      expect(verifyResult.failureDiagnostic).toBeNull();
    }

    // Negative cases for B3: Soft-Float (-march=rv32im) & double-promotion (-march=rv32imf with 0.85)
    for (const march of ['rv32im', 'rv32imf'] as const) {
      const ch4 = createCh4GoldenProject();
      const b3Stage = registry.getStage('b3')!;
      const injected = applyStageStarterFiles(ch4.playerFiles, ch4.buildConfig, b3Stage.starterFiles);
      const badFiles = injected.playerFiles.map((f) =>
        f.path === 'Makefile'
          ? {
              ...f,
              content: f.content
                .replace(/-march=rv32im(?:f)?/, `-march=${march}`)
                .replace(/^(OBJS\s*:=.*)$/m, '$1 build/src/b3_filter_lab.o'),
              mtimeSeq: f.mtimeSeq + 1,
            }
          : f,
      );
      const badVfs = new WorkspaceVfs({
        overlayFiles: getSystemOverlayFilesForStage('b3'),
        playerFiles: ensureStage4Makefile(badFiles, 'b3', injected.buildConfig).playerFiles,
      });
      const badBuild = await engine.buildVerify(badVfs, 'b3');
      expect(badBuild.ok).toBe(true);
      if (badBuild.ok) {
        const badVerify = runner.runStage(new SimulationSession(), badBuild.elf, 'b3');
        expect(badVerify.passed).toBe(false);
        expect(badVerify.failedScenarioId).toBe(2);
      }
    }
  }, 120_000);
});
