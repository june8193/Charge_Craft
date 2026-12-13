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
    expect(badBuild.targetStatuses?.['build/src/evse_pilot.o']).toBe('Cached');
    expect(badBuild.targetStatuses?.['build/src/evse_safety.o']).toBe('Cached');
    expect(badBuild.targetStatuses?.['build/src/main.o']).toBe('Rebuilt');
    const failRes = runner.runStage(new SimulationSession(), badBuild.elf, stageId);
    expect(failRes.passed).toBe(false);
    expect(failRes.failureDiagnostic?.manualSectionId).toBeTruthy();
  }
}

describe('Ch 5 Integrated EVSE State Machine (5-1) & Final Certification (ch5-cert)', () => {
  it('unlocks 5-1 on ch4-cert clear and ch5-cert (5-2) on 5-1 clear with briefings, 3-tier hints, and ranks', () => {
    const registry = new CurriculumRegistry();

    for (const id of ['5-1', 'ch5-cert']) {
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

    expect(registry.getStage('5-2')?.id).toBe('ch5-cert');
    expect(getStageRank('5-1')).toBeGreaterThan(getStageRank('ch4-cert'));
    expect(getStageRank('ch5-cert')).toBeGreaterThan(getStageRank('5-1'));
    expect(getStageRank('5-2')).toBe(getStageRank('ch5-cert'));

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
    expect(ch5AfterCh4?.nodes.map((n) => n.id)).toEqual(['5-1', 'ch5-cert']);
    expect(ch5AfterCh4?.nodes.find((n) => n.id === '5-1')?.status).toBe('active');
    expect(ch5AfterCh4?.nodes.find((n) => n.id === 'ch5-cert')?.status).toBe('locked');

    const readyForFinal = registry.withUnlockedDefaults({
      ...afterCh4,
      '5-1': { status: 'cleared' },
    });
    expect(readyForFinal['ch5-cert']).toEqual({ status: 'not_started' });
    const readyTree = registry.getTechTree(readyForFinal);
    expect(
      readyTree.chapters.find((c) => c.id === 'ch5')?.nodes.find((n) => n.id === 'ch5-cert')
        ?.status,
    ).toBe('active');
  });

  it('5-1 verifies integrated State A<->B<->C<->E<->F state machine and two-tier Fault Latch, rejecting Tier 1 non-recovery or Tier 2 unlock on unplug', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const vfs = createCh5Vfs('5-1');
    const cache: IncrementalBuildCache = { targets: {} };

    const goldenBuild = await engine.buildVerify(vfs, '5-1', undefined, { cache });
    expect(goldenBuild.ok).toBe(true);
    if (!goldenBuild.ok) return;

    const passRes = runner.runStage(new SimulationSession(), goldenBuild.elf, '5-1');
    expect(passRes.failureDiagnostic).toBeNull();
    expect(passRes.passed).toBe(true);
    expect(passRes.scenarios.length).toBeGreaterThanOrEqual(2);

    await assertNegativeCasesFail(engine, runner, vfs, cache, '5-1', [
      { recoverTier1OnStateA: 0 },
      { latchPermanentFault: 0 },
      { checkDiode: 0 },
      { enableExtiRcd: 0 },
      { checkRelayWeld: 0 },
      { checkOvercurrent: 0 },
    ]);
  });

  it('ch5-cert (5-2) passes full Ch 3~5 cumulative & dynamic stress suite with a single ELF and rejects any Ch 3/4/5 regression', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const vfs = createCh5Vfs('ch5-cert');
    const cache: IncrementalBuildCache = { targets: {} };

    const goldenBuild = await engine.buildVerify(vfs, 'ch5-cert', undefined, { cache });
    expect(goldenBuild.ok).toBe(true);
    if (!goldenBuild.ok) return;

    const certRes = runner.runStage(new SimulationSession(), goldenBuild.elf, 'ch5-cert');
    expect(certRes.failureDiagnostic).toBeNull();
    expect(certRes.passed).toBe(true);
    expect(certRes.scenarios.length).toBeGreaterThanOrEqual(11);

    // Same single ELF passes Ch 3, Ch 4, and Ch 5 stages
    for (const stageId of ['3-2', '3-3', 'ch3-cert', '4-1', '4-2', '4-3', 'ch4-cert', '5-1', '5-2']) {
      expect(runner.runStage(new SimulationSession(), goldenBuild.elf, stageId).passed).toBe(true);
    }

    await assertNegativeCasesFail(engine, runner, vfs, cache, 'ch5-cert', [
      { checkDiode: 0 },
      { enableDebounce: 0 },
      { clampEvse: 0 },
      { checkRelayWeld: 0 },
      { enableExtiRcd: 0 },
      { checkOvercurrent: 0 },
      { checkOvertemp: 0 },
      { enableWdt: 0 },
      { checkWdtReset: 0 },
      { latchPermanentFault: 0 },
      { recoverTier1OnStateA: 0 },
      { dynamicCurrentLimit: 0 },
    ]);
  }, 120_000);
});
