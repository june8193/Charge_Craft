import { describe, expect, it } from 'vitest';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import {
  CurriculumRegistry,
  getRegressionGroupStageIds,
} from '../../src/core/curriculum/CurriculumRegistry';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import {
  VerificationRunner,
  recheckChapterRegression,
} from '../../src/core/simulation/VerificationRunner';
import { getSystemOverlayFilesForStage } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { createCh3GoldenProject } from '../fixtures/ch3GoldenFirmware';

function createCh3CertVfs(options?: {
  enableDebounce?: number;
  checkDiode?: number;
  requireLock?: number;
}): WorkspaceVfs {
  const { playerFiles } = createCh3GoldenProject(options);
  return new WorkspaceVfs({
    overlayFiles: getSystemOverlayFilesForStage('ch3-cert'),
    playerFiles,
  });
}

describe('Ch 3 Certification (3-4 / ch3-cert) & 4-1 Unlock Transition', () => {
  it('provides playable ch3-cert (3-4) definition, unlocks after 3-2 & 3-3 without b2, and unlocks 4-1 on clear', () => {
    const registry = new CurriculumRegistry();

    const cert3 = registry.getStage('ch3-cert');
    expect(cert3).toBeDefined();
    expect(cert3!.id).toBe('ch3-cert');
    expect(cert3!.chapterId).toBe('ch3');
    expect(registry.getStage('3-4')?.id).toBe('ch3-cert');
    expect(registry.getHints('ch3-cert')).toHaveLength(3);
    expect(cert3!.checklist.length).toBeGreaterThanOrEqual(3);
    expect(registry.getPlayableStageIds()).toContain('ch3-cert');

    const beforeCert = registry.getTechTree({
      'ch2-cert': { status: 'cleared' },
      '3-1': { status: 'cleared' },
      '3-2': { status: 'cleared' },
      '3-3': { status: 'cleared' },
    });
    const ch3Chapter = beforeCert.chapters.find((c) => c.id === 'ch3');
    const ch4ChapterBefore = beforeCert.chapters.find((c) => c.id === 'ch4');
    expect(ch3Chapter?.nodes.find((n) => n.id === 'ch3-cert')?.status).toBe('active');
    expect(ch4ChapterBefore?.nodes.find((n) => n.id === '4-1')?.status).toBe('locked');

    const afterCertProgress = registry.withUnlockedDefaults({
      'ch2-cert': { status: 'cleared' },
      '3-1': { status: 'cleared' },
      '3-2': { status: 'cleared' },
      '3-3': { status: 'cleared' },
      'ch3-cert': { status: 'cleared' },
    });
    expect(afterCertProgress['4-1']).toEqual({ status: 'not_started' });

    const afterCert = registry.getTechTree(afterCertProgress);
    const ch4ChapterAfter = afterCert.chapters.find((c) => c.id === 'ch4');
    const node41 = ch4ChapterAfter?.nodes.find((n) => n.id === '4-1');
    expect(node41?.status).toBe('active');
    expect(node41?.requires).toEqual(['ch3-cert']);
    expect(ch4ChapterAfter?.nodes.find((n) => n.id === '4-2')?.status).toBe('active');
    expect(ch4ChapterAfter?.nodes.find((n) => n.id === '4-3')?.status).toBe('active');
    expect(ch4ChapterAfter?.nodes.find((n) => n.id === 'ch4-cert')?.status).toBe('locked');
  });

  it('passes ch3-cert (3-4) with unified Makefile SSOT firmware across 13A~63A, A->B->C, glitch, D1 short, and PP faults', async () => {
    const toolchain = new NativeCompilerToolchain();
    const engine = new BuildEngine(toolchain);
    const runner = new VerificationRunner();

    const vfs = createCh3CertVfs();
    const build = await engine.buildVerify(vfs, 'ch3-cert');
    expect(build.ok).toBe(true);
    if (!build.ok) return;

    const certResult = runner.runStage(new SimulationSession(), build.elf, 'ch3-cert');
    expect(certResult.passed).toBe(true);
    expect(certResult.scenarios.length).toBeGreaterThanOrEqual(4);

    // Same unified firmware also passes 3-1, 3-2, and 3-3 physical verification (no 3-1 53.3% duty regression)
    expect(runner.runStage(new SimulationSession(), build.elf, '3-1').passed).toBe(true);
    expect(runner.runStage(new SimulationSession(), build.elf, '3-2').passed).toBe(true);
    expect(runner.runStage(new SimulationSession(), build.elf, '3-3').passed).toBe(true);
  }, 15_000);

  it('rejects ch3-cert when D1 diode monitoring, glitch debounce, or EVSE 32A clamp is missing', async () => {
    const toolchain = new NativeCompilerToolchain();
    const engine = new BuildEngine(toolchain);
    const runner = new VerificationRunner();

    const noDiodeBuild = await engine.buildVerify(createCh3CertVfs({ checkDiode: 0 }), 'ch3-cert');
    expect(noDiodeBuild.ok).toBe(true);
    if (!noDiodeBuild.ok) return;
    const noDiodeResult = runner.runStage(new SimulationSession(), noDiodeBuild.elf, 'ch3-cert');
    expect(noDiodeResult.passed).toBe(false);

    const noDebounceBuild = await engine.buildVerify(
      createCh3CertVfs({ enableDebounce: 0 }),
      'ch3-cert',
    );
    expect(noDebounceBuild.ok).toBe(true);
    if (!noDebounceBuild.ok) return;
    const noDebounceResult = runner.runStage(
      new SimulationSession(),
      noDebounceBuild.elf,
      'ch3-cert',
    );
    expect(noDebounceResult.passed).toBe(false);

    const noLockBuild = await engine.buildVerify(createCh3CertVfs({ requireLock: 0 }), 'ch3-cert');
    expect(noLockBuild.ok).toBe(true);
    if (!noLockBuild.ok) return;
    const noLockResult = runner.runStage(new SimulationSession(), noLockBuild.elf, 'ch3-cert');
    expect(noLockResult.passed).toBe(false);
  }, 15_000);

  it('rejects fast-polling non-debounced firmware during 200us glitch window and increments ch3-cert scenarioRev', async () => {
    const registry = new CurriculumRegistry();
    expect(registry.getScenarioRev('ch3-cert')).toBeGreaterThanOrEqual(3);

    const toolchain = new NativeCompilerToolchain();
    const engine = new BuildEngine(toolchain);
    const runner = new VerificationRunner();

    const fastPollingNoDebounce = createCh3GoldenProject({ enableDebounce: 0 });
    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('ch3-cert'),
      playerFiles: fastPollingNoDebounce.playerFiles,
    });
    const build = await engine.buildVerify(vfs, 'ch3-cert');
    expect(build.ok).toBe(true);
    if (!build.ok) return;

    const result = runner.runStage(new SimulationSession(), build.elf, 'ch3-cert');
    expect(result.passed).toBe(false);
    expect(result.failedScenarioId).toBe(2);
  }, 15_000);

  it('re-verifies cleared Ch 3 stages via physical pin seam and marks regressions non-blocking (excluding b2)', async () => {
    const ch3GeneralIds = getRegressionGroupStageIds('ch3');
    expect(ch3GeneralIds).toEqual(['3-1', '3-2', '3-3']);
    expect(ch3GeneralIds).not.toContain('b2');

    const toolchain = new NativeCompilerToolchain();
    const engine = new BuildEngine(toolchain);

    const regressedVfs = createCh3CertVfs({ checkDiode: 0 });
    const regressedProgress = await recheckChapterRegression(
      '3-3',
      {
        '3-1': { status: 'cleared', clearedAt: '2026-11-24T00:00:00Z' },
        '3-2': { status: 'cleared', clearedAt: '2026-11-24T00:01:00Z' },
        '3-3': { status: 'cleared', clearedAt: '2026-11-24T00:02:00Z' },
        b2: { status: 'cleared', clearedAt: '2026-11-24T00:03:00Z' },
      },
      (stageId) => engine.buildVerify(regressedVfs, stageId),
    );

    expect(regressedProgress).not.toBeNull();
    expect(regressedProgress!['3-2']?.status).toBe('needs_reverify');
    expect(regressedProgress!['3-3']?.status).toBe('cleared');
    expect(regressedProgress!.b2?.status).toBe('cleared');

    // Fixing the diode check recovers 3-2 back to cleared
    const fixedVfs = createCh3CertVfs({ checkDiode: 1 });
    const recoveredProgress = await recheckChapterRegression(
      '3-3',
      regressedProgress!,
      (stageId) => engine.buildVerify(fixedVfs, stageId),
    );
    expect(recoveredProgress!['3-2']?.status).toBe('cleared');
  }, 15_000);
});
