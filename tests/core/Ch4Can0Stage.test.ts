import { describe, expect, it } from 'vitest';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import { getStageCapabilities } from '../../src/core/curriculum/stagePolicyCatalog';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import { VerificationRunner } from '../../src/core/simulation/VerificationRunner';
import { getSystemOverlayFilesForStage } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { buildGoldenFixtureForStage } from '../fixtures/goldenStageFixtures';

describe('Stage 4-1: CAN0 Controller, ID Mask Filter & FIFO (M6-03)', () => {
  it('unlocks CAN-FD monitor capability at 4-1 and provides CAN0 datasheet & 3-tier hints', () => {
    expect(getStageCapabilities({ activeStageId: 'ch3-cert' }).canMonitorUnlocked).toBe(false);
    expect(getStageCapabilities({ activeStageId: '4-1' }).canMonitorUnlocked).toBe(true);

    const registry = new CurriculumRegistry();
    const stage41 = registry.getStage('4-1');
    expect(stage41).toBeDefined();
    expect(stage41!.defaultManualSectionId).toBe('mcu-can0');
    expect(stage41!.title).toContain('CAN0');

    const hints = registry.getHints('4-1');
    expect(hints).toHaveLength(3);
    for (const hint of hints) {
      expect(hint.penalty).toBe(0);
    }

    const canManual = registry.getManualSection('mcu-can0');
    expect(canManual).toBeDefined();
    expect(canManual!.unlockedFromStage).toBe('4-1');
    const bodyText = [canManual!.title, canManual!.summary, ...canManual!.paragraphs].join('\n');
    expect(bodyText).toContain('0x4000_8000');
    expect(bodyText).toContain('64B');
  });

  it('passes all 4-1 verification scenarios with golden 4-1 firmware', async () => {
    const registry = new CurriculumRegistry();
    const fixture = buildGoldenFixtureForStage('4-1', registry);
    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('4-1'),
      playerFiles: fixture.playerFiles,
    });
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const build = await engine.buildVerify(vfs, '4-1');
    expect(build.ok ? '' : build.rawLog).toBe('');
    if (!build.ok) return;

    const result = new VerificationRunner().runStage(new SimulationSession(), build.elf, '4-1');
    expect(result.failureDiagnostic?.message ?? '').toBe('');
    expect(result.passed).toBe(true);
    expect(result.scenarios).toHaveLength(3);
  });

  it('rejects firmware that omits Bus-Off fault handling in 4-1', async () => {
    const registry = new CurriculumRegistry();
    const fixture = buildGoldenFixtureForStage('4-1', registry);
    const brokenFiles = fixture.playerFiles.map((f) =>
      f.path === 'src/main.c'
        ? {
            ...f,
            content: f.content.replace(/CAN0_SR_BUS_OFF/g, '0u /* omitted */'),
          }
        : f,
    );
    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('4-1'),
      playerFiles: brokenFiles,
    });
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const build = await engine.buildVerify(vfs, '4-1');
    expect(build.ok ? '' : build.rawLog).toBe('');
    if (!build.ok) return;

    const result = new VerificationRunner().runStage(new SimulationSession(), build.elf, '4-1');
    expect(result.passed).toBe(false);
    expect(result.failedScenarioId).toBe(3);
    expect(result.failureDiagnostic?.manualSectionId).toBe('mcu-can0');
  });
});
