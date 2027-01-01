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
import { createCh4E2eGoldenProject } from '../fixtures/ch4GoldenFirmware';

function createCh4E2eVfs(stageId: string, mutate?: (path: string, content: string) => string): WorkspaceVfs {
  const { playerFiles } = createCh4E2eGoldenProject();
  const updated = mutate
    ? playerFiles.map((f) => ({ ...f, content: mutate(f.path, f.content) }))
    : playerFiles;
  return new WorkspaceVfs({
    overlayFiles: getSystemOverlayFilesForStage(stageId),
    playerFiles: updated,
  });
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
    expect(ch4AfterCh3?.nodes.map((n) => n.id)).toEqual(['4-1', '4-2', 'b4', '4-3', 'b3', 'ch4-cert']);
    expect(ch4AfterCh3?.nodes.find((n) => n.id === '4-1')?.status).toBe('active');
    expect(ch4AfterCh3?.nodes.find((n) => n.id === '4-2')?.status).toBe('active');
    expect(ch4AfterCh3?.nodes.find((n) => n.id === '4-3')?.status).toBe('active');
    expect(ch4AfterCh3?.nodes.find((n) => n.id === 'b4')?.status).toBe('locked');
    expect(ch4AfterCh3?.nodes.find((n) => n.id === 'b3')?.status).toBe('locked');
    expect(ch4AfterCh3?.nodes.find((n) => n.id === 'ch4-cert')?.status).toBe('locked');

    // Clearing 4-2 unlocks optional bonuses b3 & b4, while ch4-cert remains locked without 4-1 & 4-3
    const after42 = registry.withUnlockedDefaults({
      ...afterCh3,
      '4-2': { status: 'cleared' },
    });
    expect(after42.b3).toEqual({ status: 'not_started' });
    expect(after42.b4).toEqual({ status: 'not_started' });
    const treeAfter42 = registry.getTechTree(after42);
    expect(
      treeAfter42.chapters.find((c) => c.id === 'ch4')?.nodes.find((n) => n.id === 'b3')?.status,
    ).toBe('active');
    expect(
      treeAfter42.chapters.find((c) => c.id === 'ch4')?.nodes.find((n) => n.id === 'b4')?.status,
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
    expect(ch4CertNode?.requires).not.toContain('b4');
  });

  it('4-3 verifies AUTOSAR E2E Profile 5 CRC-16, AC wrapping, 1-bit corruption discard, and AC freeze/timeout failsafe', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();

    const goldenBuild = await engine.buildVerify(createCh4E2eVfs('4-3'), '4-3');
    expect(goldenBuild.ok).toBe(true);
    if (!goldenBuild.ok) return;

    const passRes = runner.runStage(new SimulationSession(), goldenBuild.elf, '4-3');
    expect(passRes.passed).toBe(true);
    expect(passRes.scenarios.length).toBeGreaterThanOrEqual(3);

    const badBuild = await engine.buildVerify(
      createCh4E2eVfs('4-3', (path, content) =>
        path === 'src/e2e.c'
          ? content.replace('if (actual != expected) {', 'if (0) {')
          : content,
      ),
      '4-3',
    );
    expect(badBuild.ok).toBe(true);
    if (badBuild.ok) {
      expect(runner.runStage(new SimulationSession(), badBuild.elf, '4-3').passed).toBe(false);
    }
  }, 15_000);

  it('ch4-cert (4-4) passes cumulative Ch 4 CAN-FD/DBC/E2E suite with a single ELF and rejects regressions', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();

    const goldenBuild = await engine.buildVerify(createCh4E2eVfs('ch4-cert'), 'ch4-cert');
    expect(goldenBuild.ok).toBe(true);
    if (!goldenBuild.ok) return;

    const certRes = runner.runStage(new SimulationSession(), goldenBuild.elf, 'ch4-cert');
    expect(certRes.passed).toBe(true);
    expect(certRes.scenarios.length).toBeGreaterThanOrEqual(7);

    // Same single ELF passes 4-3
    expect(runner.runStage(new SimulationSession(), goldenBuild.elf, '4-3').passed).toBe(true);

    const badBuild = await engine.buildVerify(
      createCh4E2eVfs('ch4-cert', (path, content) =>
        path === 'src/dbc_matrix.c' ? content.replace(/- 40;/, '- 0;') : content,
      ),
      'ch4-cert',
    );
    expect(badBuild.ok).toBe(true);
    if (badBuild.ok) {
      expect(runner.runStage(new SimulationSession(), badBuild.elf, 'ch4-cert').passed).toBe(false);
    }
  }, 90_000);

  it('re-verifies cleared Ch 4 stages via recheckChapterRegression and marks regressions non-blocking', async () => {
    const ch4GeneralIds = getRegressionGroupStageIds('ch4');
    expect(ch4GeneralIds).toEqual(['4-1', '4-2', '4-3']);
    expect(ch4GeneralIds).not.toContain('b3');

    const engine = new BuildEngine(new NativeCompilerToolchain());
    const regressedVfs = createCh4E2eVfs('4-3', (path, content) =>
      path === 'src/e2e.c'
        ? content.replace(/crc16_update\(crc, \(uint8_t\)\(data_id & 0xFFu\)\);/, '')
        : content,
    );
    const regressedProgress = await recheckChapterRegression(
      '4-1',
      {
        '4-1': { status: 'cleared', clearedAt: '2026-11-24T00:00:00Z' },
        '4-3': { status: 'cleared', clearedAt: '2026-11-24T00:02:00Z' },
      },
      (stageId) => engine.buildVerify(regressedVfs, stageId),
    );

    expect(regressedProgress).not.toBeNull();
    expect(regressedProgress!['4-3']?.status).toBe('needs_reverify');

    const fixedVfs = createCh4E2eVfs('4-3');
    const recoveredProgress = await recheckChapterRegression(
      '4-1',
      regressedProgress!,
      (stageId) => engine.buildVerify(fixedVfs, stageId),
    );
    expect(recoveredProgress!['4-3']?.status).toBe('cleared');
  }, 20_000);

  it('ch4-cert increments scenarioRev >= 3 and rejects firmware that accepts CRC-corrupted frames', async () => {
    const registry = new CurriculumRegistry();
    expect(registry.getScenarioRev('ch4-cert')).toBeGreaterThanOrEqual(3);

    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const buggyVfs = createCh4E2eVfs('ch4-cert', (path, content) =>
      path === 'src/e2e.c'
        ? content.replace('if (actual != expected) {', 'if (0) {')
        : content,
    );
    const build = await engine.buildVerify(buggyVfs, 'ch4-cert');
    expect(build.ok).toBe(true);
    if (!build.ok) return;

    const res = runner.runStage(new SimulationSession(), build.elf, 'ch4-cert');
    expect(res.passed).toBe(false);
  }, 20_000);
});
