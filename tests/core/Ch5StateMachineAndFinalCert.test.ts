import { describe, expect, it } from 'vitest';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import type { IncrementalBuildCache } from '../../src/core/build/MakeSubsetRunner';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import { VerificationRunner } from '../../src/core/simulation/VerificationRunner';
import { getStageRank, getSystemOverlayFilesForStage } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import {
  createCh5GoldenProject,
  createCh5MainC,
  type Ch5GoldenOptions,
} from '../fixtures/ch5GoldenFirmware';

function createCh5Vfs(stageId: string, options?: Ch5GoldenOptions): WorkspaceVfs {
  const { playerFiles } = createCh5GoldenProject(options);
  return new WorkspaceVfs({
    overlayFiles: getSystemOverlayFilesForStage(stageId),
    playerFiles,
  });
}

async function assertNegativeCasesFail(
  engine: BuildEngine,
  runner: VerificationRunner,
  vfs: WorkspaceVfs,
  cache: IncrementalBuildCache,
  stageId: string,
  cases: readonly Ch5GoldenOptions[],
): Promise<void> {
  for (const badOpts of cases) {
    vfs.write('src/main.c', createCh5MainC(badOpts));
    const badBuild = await engine.buildVerify(vfs, stageId, undefined, { cache });
    expect(badBuild.ok).toBe(true);
    if (!badBuild.ok) continue;
    expect(badBuild.targetStatuses?.['build/src/evcc_app.o']).toBe('Cached');
    expect(badBuild.targetStatuses?.['build/src/main.o']).toBe('Rebuilt');
    const failRes = runner.runStage(new SimulationSession(), badBuild.elf, stageId);
    expect(failRes.passed).toBe(false);
    expect(failRes.failureDiagnostic?.manualSectionId).toBeTruthy();
  }
}

describe('Ch 5 EVCC Safety Protection (5-1, 5-2), AC Integration (5-3) & Ch 5 Cert (ch5-cert)', () => {
  it('unlocks 5-1 -> 5-2 -> 5-3 -> ch5-cert linearly after ch4-cert with EVCC briefings, 3-tier hints, and b3 EVCC alignment', () => {
    const registry = new CurriculumRegistry();

    for (const id of ['5-1', '5-2', '5-3', 'ch5-cert']) {
      const stage = registry.getStage(id);
      expect(stage).toBeDefined();
      expect(stage!.chapterId).toBe('ch5');
      expect(stage!.checklist.length).toBeGreaterThanOrEqual(3);
      expect(registry.getPlayableStageIds()).toContain(id);

      const hints = registry.getHints(id);
      expect(hints).toHaveLength(3);
      for (const hint of hints) {
        expect(hint.penalty).toBe(0);
        expect(hint.manualSectionId).toBeTruthy();
        expect(hint.body).not.toMatch(/\*\s*\(\s*volatile\s+uint32_t\s*\*\s*\)\s*0x4000/i);
      }
    }

    const b3Stage = registry.getStage('b3');
    expect(b3Stage?.briefing.context).toContain('EVCC');

    expect(registry.getStage('5-4')?.id).toBe('ch5-cert');
    expect(getStageRank('5-1')).toBeGreaterThan(getStageRank('ch4-cert'));
    expect(getStageRank('5-2')).toBeGreaterThan(getStageRank('5-1'));
    expect(getStageRank('5-3')).toBeGreaterThan(getStageRank('5-2'));
    expect(getStageRank('ch5-cert')).toBeGreaterThan(getStageRank('5-3'));
    expect(getStageRank('5-4')).toBe(getStageRank('ch5-cert'));

    const afterCh4 = registry.withUnlockedDefaults({
      'ch3-cert': { status: 'cleared' },
      '4-1': { status: 'cleared' },
      '4-2': { status: 'cleared' },
      '4-3': { status: 'cleared' },
      'ch4-cert': { status: 'cleared' },
    });
    expect(afterCh4['5-1']).toEqual({ status: 'not_started' });

    const treeAfterCh4 = registry.getTechTree(afterCh4);
    const ch5AfterCh4 = treeAfterCh4.chapters.find((c) => c.id === 'ch5');
    expect(ch5AfterCh4?.nodes.map((n) => n.id)).toEqual(['5-1', '5-2', '5-3', 'ch5-cert']);
    expect(ch5AfterCh4?.nodes.find((n) => n.id === '5-1')?.status).toBe('active');
    expect(ch5AfterCh4?.nodes.find((n) => n.id === '5-2')?.status).toBe('locked');
    expect(ch5AfterCh4?.nodes.find((n) => n.id === '5-3')?.status).toBe('locked');
    expect(ch5AfterCh4?.nodes.find((n) => n.id === 'ch5-cert')?.status).toBe('locked');

    const readyForCert = registry.withUnlockedDefaults({
      ...afterCh4,
      '5-1': { status: 'cleared' },
      '5-2': { status: 'cleared' },
      '5-3': { status: 'cleared' },
    });
    expect(readyForCert['ch5-cert']).toEqual({ status: 'not_started' });
    const readyTree = registry.getTechTree(readyForCert);
    expect(
      readyTree.chapters.find((c) => c.id === 'ch5')?.nodes.find((n) => n.id === 'ch5-cert')
        ?.status,
    ).toBe('active');
  });

  it('5-1 verifies inlet over-temp (>85°C), VCU Gear P loss, and CP loss 100ms S2 open + OBC 0A cutoff', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const vfs = createCh5Vfs('5-1');
    const cache: IncrementalBuildCache = { targets: {} };

    const goldenBuild = await engine.buildVerify(vfs, '5-1', undefined, { cache });
    expect(goldenBuild.ok ? '' : goldenBuild.rawLog).toBe('');
    if (!goldenBuild.ok) return;

    const passRes = runner.runStage(new SimulationSession(), goldenBuild.elf, '5-1');
    expect(passRes.failureDiagnostic?.message ?? '').toBe('');
    expect(passRes.passed).toBe(true);
    expect(passRes.scenarios.length).toBeGreaterThanOrEqual(2);

    await assertNegativeCasesFail(engine, runner, vfs, cache, '5-1', [
      { checkOvertemp: 0 },
      { checkGearP: 0 },
      { checkCpLoss: 0 },
    ]);
  }, 30_000);

  it('5-2 verifies WDT hang reset (SYS->RST_SR WDT_FLAG) and Tier 1 cable-unplug recovery vs Tier 2 permanent Fault Latch', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const vfs = createCh5Vfs('5-2');
    const cache: IncrementalBuildCache = { targets: {} };

    const goldenBuild = await engine.buildVerify(vfs, '5-2', undefined, { cache });
    expect(goldenBuild.ok ? '' : goldenBuild.rawLog).toBe('');
    if (!goldenBuild.ok) return;

    const passRes = runner.runStage(new SimulationSession(), goldenBuild.elf, '5-2');
    expect(passRes.failureDiagnostic?.message ?? '').toBe('');
    expect(passRes.passed).toBe(true);
    expect(passRes.scenarios.length).toBeGreaterThanOrEqual(2);

    await assertNegativeCasesFail(engine, runner, vfs, cache, '5-2', [
      { enableWdt: 0 },
      { checkWdtReset: 0 },
      { recoverTier1OnStateA: 0 },
      { latchPermanentFault: 0 },
    ]);
  }, 45_000);

  it('5-3 verifies full AC slow sequence (plug-in -> Gear P -> lock -> S2 ON -> min(CP,PP,BMS) dynamic -> clean stop unlock)', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const vfs = createCh5Vfs('5-3');
    const cache: IncrementalBuildCache = { targets: {} };

    const goldenBuild = await engine.buildVerify(vfs, '5-3', undefined, { cache });
    expect(goldenBuild.ok ? '' : goldenBuild.rawLog).toBe('');
    if (!goldenBuild.ok) return;

    const passRes = runner.runStage(new SimulationSession(), goldenBuild.elf, '5-3');
    expect(passRes.failureDiagnostic?.message ?? '').toBe('');
    expect(passRes.passed).toBe(true);
    expect(passRes.scenarios.length).toBeGreaterThanOrEqual(2);

    await assertNegativeCasesFail(engine, runner, vfs, cache, '5-3', [
      { requireInletLockForS2: 0 },
      { dynamicCurrentMin: 0 },
      { cleanStopUnlock: 0 },
    ]);
  }, 45_000);

  it('ch5-cert (5-4) passes cumulative Ch 3~5 EVCC AC slow cert (including E2E faults, WDT, 2-tier latch, min(CP,PP,BMS)) with a single ELF', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const vfs = createCh5Vfs('ch5-cert');
    const cache: IncrementalBuildCache = { targets: {} };

    const goldenBuild = await engine.buildVerify(vfs, 'ch5-cert', undefined, { cache });
    expect(goldenBuild.ok ? '' : goldenBuild.rawLog).toBe('');
    if (!goldenBuild.ok) return;

    const certRes = runner.runStage(new SimulationSession(), goldenBuild.elf, 'ch5-cert');
    expect(certRes.failureDiagnostic?.message ?? '').toBe('');
    expect(certRes.passed).toBe(true);
    expect(certRes.scenarios.length).toBeGreaterThanOrEqual(7);

    for (const stageId of ['5-1', '5-2', '5-3', '5-4']) {
      expect(runner.runStage(new SimulationSession(), goldenBuild.elf, stageId).passed).toBe(true);
    }

    await assertNegativeCasesFail(engine, runner, vfs, cache, 'ch5-cert', [
      { checkOvertemp: 0 },
      { checkGearP: 0 },
      { checkCpLoss: 0 },
      { enableWdt: 0 },
      { checkWdtReset: 0 },
      { recoverTier1OnStateA: 0 },
      { latchPermanentFault: 0 },
      { requireInletLockForS2: 0 },
      { dynamicCurrentMin: 0 },
      { cleanStopUnlock: 0 },
    ]);
  }, 120_000);
});
