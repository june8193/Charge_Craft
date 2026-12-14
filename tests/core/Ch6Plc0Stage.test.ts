import { describe, expect, it } from 'vitest';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import { getStageCapabilities, getStagePolicy } from '../../src/core/curriculum/stagePolicyCatalog';
import { computeVerticalTechTreeLayout } from '../../src/core/curriculum/techTreeLayout';
import { TECH_TREE_CHAPTERS } from '../../src/core/curriculum/curriculumData';
import { CONCEPT_GLOSSARY } from '../../src/core/curriculum/conceptGlossaryData';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import { VerificationRunner } from '../../src/core/simulation/VerificationRunner';
import { getSystemOverlayFilesForStage } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { buildGoldenFixtureForStage } from '../fixtures/goldenStageFixtures';

describe('Stage 6-1: PLC0 L2 FIFO & CP 5% HLC Branch (M7-01)', () => {
  it('registers 6-1 in stagePolicyCatalog, CurriculumRegistry, techTreeLayout, and capabilities', () => {
    const registry = new CurriculumRegistry();
    expect(registry.getPlayableStageIds()).toContain('6-1');

    const policy = getStagePolicy('6-1');
    expect(policy.isKnown).toBe(true);
    expect(policy.chapterId).toBe('ch6');
    expect(policy.regressionGroup).toBe('ch6');
    expect(policy.buildMode).toBe('makefile_ssot');

    const caps = getStageCapabilities({ activeStageId: '6-1' });
    expect(caps.plcV2gAnalyzerUnlocked).toBe(true);
    expect(caps.canMonitorUnlocked).toBe(true);

    const caps54 = getStageCapabilities({ activeStageId: 'ch5-cert' });
    expect(caps54.plcV2gAnalyzerUnlocked).toBe(false);

    const layout = computeVerticalTechTreeLayout(registry.getTechTree({}));
    expect(layout.nodes.some((n) => n.node.id === '6-1')).toBe(true);
  });

  it('provides zero-outside-knowledge 6-1 briefing, mcu-plc0 manual section, and concept glossary', () => {
    const registry = new CurriculumRegistry();
    const stage61 = registry.getStage('6-1');
    expect(stage61).toBeDefined();
    expect(stage61!.defaultManualSectionId).toBe('mcu-plc0');

    const hints = registry.getHints('6-1');
    expect(hints).toHaveLength(3);
    for (const hint of hints) {
      expect(hint.penalty).toBe(0);
    }

    const ch6 = TECH_TREE_CHAPTERS.find((c) => c.id === 'ch6');
    expect(ch6).toBeDefined();
    expect(ch6!.nodes.some((n) => n.id === '6-1' && n.requires.includes('ch5-cert'))).toBe(true);

    const plcManual = registry.getManualSection('mcu-plc0');
    expect(plcManual).toBeDefined();
    expect(plcManual!.unlockedFromStage).toBe('6-1');
    expect(plcManual!.mermaidDiagrams?.length).toBeGreaterThan(0);
    const bodyText = [plcManual!.title, plcManual!.summary, ...plcManual!.paragraphs].join('\n');
    expect(bodyText).toContain('0x4000_9000');

    const plcConcept = CONCEPT_GLOSSARY.find((c) => c.relatedManualSectionId === 'mcu-plc0');
    expect(plcConcept).toBeDefined();
  });

  it('passes 6-1 verification scenarios (CP 5% HLC, 60..1518B L2 boundary, and AC 10..96% non-regression) with golden firmware', async () => {
    const registry = new CurriculumRegistry();
    const fixture = buildGoldenFixtureForStage('6-1', registry);
    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('6-1'),
      playerFiles: fixture.playerFiles,
    });
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const build = await engine.buildVerify(vfs, '6-1');
    expect(build.ok ? '' : build.rawLog).toBe('');
    if (!build.ok) return;

    const result = new VerificationRunner().runStage(new SimulationSession(), build.elf, '6-1');
    expect(result.failureDiagnostic?.message ?? '').toBe('');
    expect(result.passed).toBe(true);
    expect(result.scenarios).toHaveLength(3);
  });
});
