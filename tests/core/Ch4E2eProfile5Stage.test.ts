import { describe, expect, it } from 'vitest';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import { VerificationRunner } from '../../src/core/simulation/VerificationRunner';
import { getSystemOverlayFilesForStage } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { buildGoldenFixtureForStage } from '../fixtures/goldenStageFixtures';

describe('Stage 4-3 & ch4-cert: AUTOSAR E2E Profile 5 & Vehicle CAN-FD Cert (M6-05)', () => {
  it('provides 4-3 and ch4-cert curriculum, e2e-profile-5 manual with Data ID & Mermaid, concepts, and 3-tier hints', () => {
    const registry = new CurriculumRegistry();
    const stage43 = registry.getStage('4-3');
    const stageCert = registry.getStage('ch4-cert');
    expect(stage43).toBeDefined();
    expect(stage43!.defaultManualSectionId).toBe('e2e-profile-5');
    expect(stage43!.title).toContain('E2E Profile 5');
    expect(stageCert).toBeDefined();
    expect(stageCert!.defaultManualSectionId).toBe('e2e-profile-5');

    for (const id of ['4-3', 'ch4-cert']) {
      const hints = registry.getHints(id);
      expect(hints).toHaveLength(3);
      for (const hint of hints) {
        expect(hint.penalty).toBe(0);
      }
    }

    const e2eManual = registry.getManualSection('e2e-profile-5', '4-3');
    expect(e2eManual).toBeDefined();
    expect(e2eManual!.unlockedFromStage).toBe('4-3');
    const bodyText = [
      e2eManual!.title,
      e2eManual!.summary,
      ...e2eManual!.paragraphs,
      ...(e2eManual!.codeExamples?.map((ex) => ex.code) ?? []),
      ...(e2eManual!.mermaidDiagrams?.map((d) => d.code) ?? []),
    ].join('\n');
    expect(bodyText).toContain('0x1021');
    expect(bodyText).toContain('0xFFFF');
    expect(bodyText).toContain('0x1101');
    expect(bodyText).toContain('0x1201');
    expect(bodyText).toContain('ΔAC');
    expect(bodyText).toContain('stateDiagram-v2');

    const conceptE2e = registry.getConceptEntry('concept-e2e-profile-5', '4-3');
    const conceptAc = registry.getConceptEntry('concept-alive-counter', '4-3');
    const conceptDataId = registry.getConceptEntry('concept-data-id', '4-3');
    expect(conceptE2e?.unlocked).toBe(true);
    expect(conceptAc?.unlocked).toBe(true);
    expect(conceptDataId?.unlocked).toBe(true);
  });

  it('passes all 4-3 E2E Profile 5 verification scenarios with golden 4-3 firmware', async () => {
    const registry = new CurriculumRegistry();
    const fixture = buildGoldenFixtureForStage('4-3', registry);
    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('4-3'),
      playerFiles: fixture.playerFiles,
    });
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const build = await engine.buildVerify(vfs, '4-3');
    expect(build.ok ? '' : build.rawLog).toBe('');
    if (!build.ok) return;

    const result = new VerificationRunner().runStage(new SimulationSession(), build.elf, '4-3');
    expect(result.failureDiagnostic?.message ?? '').toBe('');
    expect(result.passed).toBe(true);
    expect(result.scenarios).toHaveLength(3);
  });

  it('rejects firmware that omits implicit Data ID from E2E CRC-16 in 4-3', async () => {
    const registry = new CurriculumRegistry();
    const fixture = buildGoldenFixtureForStage('4-3', registry);
    const brokenFiles = fixture.playerFiles.map((f) =>
      f.path === 'src/e2e.c'
        ? {
            ...f,
            content: f.content.replace(/crc16_update\(crc, \(uint8_t\)\(data_id & 0xFFu\)\);/, '/* omitted data_id */'),
          }
        : f,
    );
    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('4-3'),
      playerFiles: brokenFiles,
    });
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const build = await engine.buildVerify(vfs, '4-3');
    expect(build.ok ? '' : build.rawLog).toBe('');
    if (!build.ok) return;

    const result = new VerificationRunner().runStage(new SimulationSession(), build.elf, '4-3');
    expect(result.passed).toBe(false);
    expect(result.failureDiagnostic?.manualSectionId).toBe('e2e-profile-5');
  });

  it('passes all ch4-cert vehicle CAN-FD E2E certification scenarios with golden ch4-cert firmware', async () => {
    const registry = new CurriculumRegistry();
    const fixture = buildGoldenFixtureForStage('ch4-cert', registry);
    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('ch4-cert'),
      playerFiles: fixture.playerFiles,
    });
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const build = await engine.buildVerify(vfs, 'ch4-cert');
    expect(build.ok ? '' : build.rawLog).toBe('');
    if (!build.ok) return;

    const result = new VerificationRunner().runStage(new SimulationSession(), build.elf, 'ch4-cert');
    expect(result.failureDiagnostic?.message ?? '').toBe('');
    expect(result.passed).toBe(true);
    expect(result.scenarios.length).toBeGreaterThanOrEqual(6);
  });
});
