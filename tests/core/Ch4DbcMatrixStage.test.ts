import { describe, expect, it } from 'vitest';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import { VerificationRunner } from '../../src/core/simulation/VerificationRunner';
import { getSystemOverlayFilesForStage } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { buildGoldenFixtureForStage } from '../fixtures/goldenStageFixtures';

describe('Stage 4-2: Vehicle VCU/BMS/OBC CAN-FD DBC Matrix & Endian Codec (M6-04)', () => {
  it('provides 4-2 DBC Matrix curriculum, can-dbc-matrix manual, concepts, and 3-tier hints', () => {
    const registry = new CurriculumRegistry();
    const stage42 = registry.getStage('4-2');
    expect(stage42).toBeDefined();
    expect(stage42!.defaultManualSectionId).toBe('can-dbc-matrix');
    expect(stage42!.title).toContain('DBC');

    const hints = registry.getHints('4-2');
    expect(hints).toHaveLength(3);
    for (const hint of hints) {
      expect(hint.penalty).toBe(0);
    }

    const dbcManual = registry.getManualSection('can-dbc-matrix', '4-2');
    expect(dbcManual).toBeDefined();
    expect(dbcManual!.unlockedFromStage).toBe('4-2');
    const bodyText = [
      dbcManual!.title,
      dbcManual!.summary,
      ...dbcManual!.paragraphs,
      ...(dbcManual!.codeExamples?.map((ex) => ex.code) ?? []),
    ].join('\n');
    expect(bodyText).toContain('0x110');
    expect(bodyText).toContain('0x120');
    expect(bodyText).toContain('0x130');
    expect(bodyText).toContain('0x210');
    expect(bodyText).toContain('0x220');
    expect(bodyText).toContain('-40');
  });

  it('passes all 4-2 DBC matrix verification scenarios with golden 4-2 firmware', async () => {
    const registry = new CurriculumRegistry();
    const fixture = buildGoldenFixtureForStage('4-2', registry);
    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('4-2'),
      playerFiles: fixture.playerFiles,
    });
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const build = await engine.buildVerify(vfs, '4-2');
    expect(build.ok ? '' : build.rawLog).toBe('');
    if (!build.ok) return;

    const result = new VerificationRunner().runStage(new SimulationSession(), build.elf, '4-2');
    expect(result.failureDiagnostic?.message ?? '').toBe('');
    expect(result.passed).toBe(true);
    expect(result.scenarios).toHaveLength(3);
  });

  it('rejects firmware that ignores OBC -40 C offset / over-temperature cutoff in 4-2', async () => {
    const registry = new CurriculumRegistry();
    const fixture = buildGoldenFixtureForStage('4-2', registry);
    const brokenFiles = fixture.playerFiles.map((f) =>
      f.path === 'src/dbc_matrix.c'
        ? {
            ...f,
            content: f.content.replace(/- 40;/, '- 0; /* omitted offset */'),
          }
        : f,
    );
    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('4-2'),
      playerFiles: brokenFiles,
    });
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const build = await engine.buildVerify(vfs, '4-2');
    expect(build.ok ? '' : build.rawLog).toBe('');
    if (!build.ok) return;

    const result = new VerificationRunner().runStage(new SimulationSession(), build.elf, '4-2');
    expect(result.passed).toBe(false);
    expect(result.failureDiagnostic?.manualSectionId).toBe('can-dbc-matrix');
  });
});
