import { describe, expect, it } from 'vitest';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import type { IncrementalBuildCache } from '../../src/core/build/MakeSubsetRunner';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import {
  CH4_GENERAL_STAGE_IDS,
  VerificationRunner,
  recheckCh4Stages,
} from '../../src/core/simulation/VerificationRunner';
import { getSystemOverlayFilesForStage } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import {
  createCh4GoldenProject,
  createCh4MainC,
  type Ch4GoldenOptions,
} from '../fixtures/ch4GoldenFirmware';

function createCh4Vfs(stageId: string, options?: Ch4GoldenOptions): WorkspaceVfs {
  const { playerFiles } = createCh4GoldenProject(options);
  return new WorkspaceVfs({
    overlayFiles: getSystemOverlayFilesForStage(stageId),
    playerFiles,
  });
}

async function assertCh4NegativeCasesFail(
  engine: BuildEngine,
  runner: VerificationRunner,
  vfs: WorkspaceVfs,
  cache: IncrementalBuildCache,
  stageId: string,
  cases: readonly Ch4GoldenOptions[],
): Promise<void> {
  for (const badOpts of cases) {
    vfs.write('src/main.c', createCh4MainC(badOpts));
    const badBuild = await engine.buildVerify(vfs, stageId, undefined, { cache });
    expect(badBuild.ok).toBe(true);
    if (!badBuild.ok) continue;
    expect(badBuild.targetStatuses?.['build/src/evse_pilot.o']).toBe('Cached');
    expect(badBuild.targetStatuses?.['build/src/evse_safety.o']).toBe('Cached');
    expect(badBuild.targetStatuses?.['build/src/main.o']).toBe('Rebuilt');
    expect(runner.runStage(new SimulationSession(), badBuild.elf, stageId).passed).toBe(false);
  }
}

describe('Ch 4 Safety Stages (4-1..4-3 parallel) & Ch 4 Certification (ch4-cert)', () => {
  it('unlocks 4-1, 4-2, 4-3 in parallel on ch3-cert clear and requires all three to unlock ch4-cert (4-4)', () => {
    const registry = new CurriculumRegistry();

    for (const id of ['4-1', '4-2', '4-3', 'ch4-cert']) {
      const stage = registry.getStage(id);
      expect(stage).toBeDefined();
      expect(stage!.chapterId).toBe('ch4');
      expect(stage!.checklist.length).toBeGreaterThanOrEqual(3);
      expect(registry.getPlayableStageIds()).toContain(id);

      const hints = registry.getHints(id);
      expect(hints).toHaveLength(3);
      for (const hint of hints) {
        expect(hint.penalty).toBe(0);
        expect(hint.body).not.toMatch(/\*\s*\(\s*volatile\s+uint32_t\s*\*\s*\)\s*0x4000/i);
      }
    }
    expect(registry.getStage('4-4')?.id).toBe('ch4-cert');

    const afterCh3 = registry.withUnlockedDefaults({
      'ch2-cert': { status: 'cleared' },
      '3-1': { status: 'cleared' },
      '3-2': { status: 'cleared' },
      '3-3': { status: 'cleared' },
      'ch3-cert': { status: 'cleared' },
    });
    expect(afterCh3['4-1']).toEqual({ status: 'not_started' });
    expect(afterCh3['4-2']).toEqual({ status: 'not_started' });
    expect(afterCh3['4-3']).toEqual({ status: 'not_started' });

    const treeAfterCh3 = registry.getTechTree(afterCh3);
    const ch4AfterCh3 = treeAfterCh3.chapters.find((c) => c.id === 'ch4');
    expect(ch4AfterCh3?.nodes.map((n) => n.id)).toEqual(['4-1', '4-2', '4-3', 'b3', 'ch4-cert']);
    expect(ch4AfterCh3?.nodes.find((n) => n.id === '4-1')?.status).toBe('active');
    expect(ch4AfterCh3?.nodes.find((n) => n.id === '4-2')?.status).toBe('active');
    expect(ch4AfterCh3?.nodes.find((n) => n.id === '4-3')?.status).toBe('active');
    expect(ch4AfterCh3?.nodes.find((n) => n.id === 'b3')?.status).toBe('locked');
    expect(ch4AfterCh3?.nodes.find((n) => n.id === 'ch4-cert')?.status).toBe('locked');

    // Clearing 4-2 unlocks optional bonus b3, while ch4-cert remains locked without 4-1 & 4-3
    const after42 = registry.withUnlockedDefaults({
      ...afterCh3,
      '4-2': { status: 'cleared' },
    });
    expect(after42.b3).toEqual({ status: 'not_started' });
    const treeAfter42 = registry.getTechTree(after42);
    expect(
      treeAfter42.chapters.find((c) => c.id === 'ch4')?.nodes.find((n) => n.id === 'b3')?.status,
    ).toBe('active');

    // Partial completion (4-1 & 4-2 only) must keep ch4-cert locked
    const partialTree = registry.getTechTree({
      ...afterCh3,
      '4-1': { status: 'cleared' },
      '4-2': { status: 'cleared' },
    });
    expect(
      partialTree.chapters.find((c) => c.id === 'ch4')?.nodes.find((n) => n.id === 'ch4-cert')
        ?.status,
    ).toBe('locked');

    // All three cleared unlocks ch4-cert
    const readyForCert = registry.withUnlockedDefaults({
      ...afterCh3,
      '4-1': { status: 'cleared' },
      '4-2': { status: 'cleared' },
      '4-3': { status: 'cleared' },
    });
    expect(readyForCert['ch4-cert']).toEqual({ status: 'not_started' });
    const readyTree = registry.getTechTree(readyForCert);
    const ch4CertNode = readyTree.chapters.find((c) => c.id === 'ch4')?.nodes.find((n) => n.id === 'ch4-cert');
    expect(ch4CertNode?.status).toBe('active');
    expect(ch4CertNode?.requires).not.toContain('b3');
  });

  it('4-1 verifies 100ms cutoff (with ~20ms mechanical delay) and relay weld permanent State F latch, rejecting missing weld/latch checks', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const vfs = createCh4Vfs('4-1');
    const cache: IncrementalBuildCache = { targets: {} };

    const goldenBuild = await engine.buildVerify(vfs, '4-1', undefined, { cache });
    expect(goldenBuild.ok).toBe(true);
    if (!goldenBuild.ok) return;

    const passRes = runner.runStage(new SimulationSession(), goldenBuild.elf, '4-1');
    expect(passRes.passed).toBe(true);
    expect(passRes.scenarios.length).toBeGreaterThanOrEqual(2);

    await assertCh4NegativeCasesFail(engine, runner, vfs, cache, '4-1', [
      { checkRelayWeld: 0 },
      { latchPermanentFault: 0 },
    ]);
  });

  it('4-2 verifies EXTI RCD immediate cutoff + permanent State F latch and ADC0 overcurrent/overtemp protection', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const vfs = createCh4Vfs('4-2');
    const cache: IncrementalBuildCache = { targets: {} };

    const goldenBuild = await engine.buildVerify(vfs, '4-2', undefined, { cache });
    expect(goldenBuild.ok).toBe(true);
    if (!goldenBuild.ok) return;

    const passRes = runner.runStage(new SimulationSession(), goldenBuild.elf, '4-2');
    expect(passRes.passed).toBe(true);
    expect(passRes.scenarios.length).toBeGreaterThanOrEqual(3);

    await assertCh4NegativeCasesFail(engine, runner, vfs, cache, '4-2', [
      { enableExtiRcd: 0 },
      { checkOvercurrent: 0 },
      { checkOvertemp: 0 },
    ]);
  });

  it('4-3 verifies WDT periodic kick during normal loop, hardware reset GPIO 0 on hang, and SYS->RST_SR safe state entry', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const vfs = createCh4Vfs('4-3');
    const cache: IncrementalBuildCache = { targets: {} };

    const goldenBuild = await engine.buildVerify(vfs, '4-3', undefined, { cache });
    expect(goldenBuild.ok).toBe(true);
    if (!goldenBuild.ok) return;

    const passRes = runner.runStage(new SimulationSession(), goldenBuild.elf, '4-3');
    expect(passRes.passed).toBe(true);
    expect(passRes.scenarios.length).toBeGreaterThanOrEqual(2);

    await assertCh4NegativeCasesFail(engine, runner, vfs, cache, '4-3', [
      { enableWdt: 0 },
      { checkWdtReset: 0 },
    ]);
  });

  it('ch4-cert (4-4) passes cumulative Ch 3~4 stress suite with a single ELF and rejects any Ch 3 or Ch 4 safety regression', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const vfs = createCh4Vfs('ch4-cert');
    const cache: IncrementalBuildCache = { targets: {} };

    const goldenBuild = await engine.buildVerify(vfs, 'ch4-cert', undefined, { cache });
    expect(goldenBuild.ok).toBe(true);
    if (!goldenBuild.ok) return;

    const certRes = runner.runStage(new SimulationSession(), goldenBuild.elf, 'ch4-cert');
    expect(certRes.passed).toBe(true);
    expect(certRes.scenarios.length).toBeGreaterThanOrEqual(8);

    // Same single ELF passes Ch 3 and Ch 4 stages
    for (const stageId of ['3-2', '3-3', 'ch3-cert', '4-1', '4-2', '4-3']) {
      expect(runner.runStage(new SimulationSession(), goldenBuild.elf, stageId).passed).toBe(true);
    }

    await assertCh4NegativeCasesFail(engine, runner, vfs, cache, 'ch4-cert', [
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
    ]);
  }, 90_000);

  it('re-verifies cleared Ch 4 stages via recheckCh4Stages and marks regressions non-blocking', async () => {
    expect(CH4_GENERAL_STAGE_IDS).toEqual(['4-1', '4-2', '4-3']);
    expect(CH4_GENERAL_STAGE_IDS).not.toContain('b3');

    const engine = new BuildEngine(new NativeCompilerToolchain());
    const cache: IncrementalBuildCache = { targets: {} };
    const vfs = createCh4Vfs('4-2', { checkOvertemp: 0 });
    const regressedProgress = await recheckCh4Stages(
      '4-1',
      {
        '4-1': { status: 'cleared', clearedAt: '2026-11-24T00:00:00Z' },
        '4-2': { status: 'cleared', clearedAt: '2026-11-24T00:01:00Z' },
        '4-3': { status: 'cleared', clearedAt: '2026-11-24T00:02:00Z' },
      },
      (stageId) => engine.buildVerify(vfs, stageId, undefined, { cache }),
    );

    expect(regressedProgress).not.toBeNull();
    expect(regressedProgress!['4-2']?.status).toBe('needs_reverify');
    expect(regressedProgress!['4-1']?.status).toBe('cleared');
    expect(regressedProgress!['4-3']?.status).toBe('cleared');

    vfs.write('src/main.c', createCh4MainC());
    const recoveredProgress = await recheckCh4Stages(
      '4-1',
      regressedProgress!,
      (stageId) => engine.buildVerify(vfs, stageId, undefined, { cache }),
    );
    expect(recoveredProgress!['4-2']?.status).toBe('cleared');
  });

  it('ch4-cert rejects firmware that permanently latches Tier 1 transient faults (e.g. D1 short) instead of clearing on State A, and increments scenarioRev', async () => {
    const registry = new CurriculumRegistry();
    expect(registry.getScenarioRev('ch4-cert')).toBeGreaterThanOrEqual(2);

    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();

    const ch4Project = createCh4GoldenProject();
    const origPilotC = ch4Project.playerFiles.find((f) => f.path === 'src/evse_pilot.c')!.content;
    const buggyPilotC = origPilotC
      .replace(
        'static uint8_t g_fault_debounced = 0u;',
        'static uint8_t g_fault_debounced = 0u;\nstatic uint8_t g_wrong_tier1_latch = 0u;',
      )
      .replace(
        '  if (g_fault_debounced != 0u || pp_invalid != 0u) {\n    GPIO->BSRR = (1u << (16 + 0)) | (1u << 2); // COIL OFF, FAULT_LED ON\n    return;\n  }',
        '  if (g_fault_debounced != 0u || pp_invalid != 0u) {\n    g_wrong_tier1_latch = 1u;\n  }\n  if (g_wrong_tier1_latch != 0u) {\n    GPIO->BSRR = (1u << (16 + 0)) | (1u << 2);\n    TIM0->CR = (1u << 0) | (1u << 4);\n    return;\n  }',
      );
    expect(buggyPilotC).not.toBe(origPilotC);

    const buggyVfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('ch4-cert'),
      playerFiles: ch4Project.playerFiles.map((f) =>
        f.path === 'src/evse_pilot.c' ? { ...f, content: buggyPilotC, mtimeSeq: f.mtimeSeq + 1 } : f,
      ),
    });
    const build = await engine.buildVerify(buggyVfs, 'ch4-cert');
    expect(build.ok).toBe(true);
    if (!build.ok) return;

    const res = runner.runStage(new SimulationSession(), build.elf, 'ch4-cert');
    expect(res.passed).toBe(false);
  });
});
