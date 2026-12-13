import { describe, expect, it } from 'vitest';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import { TECH_TREE_CHAPTERS } from '../../src/core/curriculum/curriculumData';
import { CONCEPT_GLOSSARY } from '../../src/core/curriculum/conceptGlossaryData';
import { getStageCapabilities, getStagePolicy } from '../../src/core/curriculum/stagePolicyCatalog';
import { computeVerticalTechTreeLayout } from '../../src/core/curriculum/techTreeLayout';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import { VerificationRunner } from '../../src/core/simulation/VerificationRunner';
import { getSystemOverlayFilesForStage } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { buildGoldenFixtureForStage } from '../fixtures/goldenStageFixtures';

describe('Stage 6-2: Ethernet II & HomePlug MME(0x88E1) Codec (M7-02)', () => {
  it('registers 6-2 in stagePolicyCatalog, CurriculumRegistry, techTreeLayout, and capabilities', () => {
    const registry = new CurriculumRegistry();
    expect(registry.getPlayableStageIds()).toContain('6-2');

    const policy = getStagePolicy('6-2');
    expect(policy.isKnown).toBe(true);
    expect(policy.chapterId).toBe('ch6');
    expect(policy.regressionGroup).toBe('ch6');
    expect(policy.buildMode).toBe('makefile_ssot');

    const caps = getStageCapabilities({ activeStageId: '6-2' });
    expect(caps.plcV2gAnalyzerUnlocked).toBe(true);
    expect(caps.canMonitorUnlocked).toBe(true);

    const layout = computeVerticalTechTreeLayout(registry.getTechTree({}));
    expect(layout.nodes.some((n) => n.node.id === '6-2')).toBe(true);
  });

  it('provides zero-outside-knowledge 6-2 briefing, mme manual section, and concept glossary', () => {
    const registry = new CurriculumRegistry();
    const stage62 = registry.getStage('6-2');
    expect(stage62).toBeDefined();
    expect(stage62!.defaultManualSectionId).toBe('plc-mme-0x88e1');

    const hints = registry.getHints('6-2');
    expect(hints).toHaveLength(3);
    for (const hint of hints) {
      expect(hint.penalty).toBe(0);
    }

    const ch6 = TECH_TREE_CHAPTERS.find((c) => c.id === 'ch6');
    expect(ch6).toBeDefined();
    expect(ch6!.nodes.some((n) => n.id === '6-2' && n.requires.includes('6-1'))).toBe(true);

    const mmeManual = registry.getManualSection('plc-mme-0x88e1');
    expect(mmeManual).toBeDefined();
    expect(mmeManual!.unlockedFromStage).toBe('6-2');
    expect(mmeManual!.mermaidDiagrams?.length).toBeGreaterThan(0);
    const bodyText = [mmeManual!.title, mmeManual!.summary, ...mmeManual!.paragraphs].join('\n');
    expect(bodyText).toContain('0x88E1');
    expect(bodyText).toContain('MMTYPE');

    const mmeConcept = CONCEPT_GLOSSARY.find((c) => c.relatedManualSectionId === 'plc-mme-0x88e1');
    expect(mmeConcept).toBeDefined();
  });

  it('passes 6-2 verification scenarios (unicast MME .REQ->.CNF, invalid EtherType/MMV/length drop, mixed-endian & AC non-regression)', async () => {
    const registry = new CurriculumRegistry();
    const fixture = buildGoldenFixtureForStage('6-2', registry);
    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('6-2'),
      playerFiles: fixture.playerFiles,
    });
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const build = await engine.buildVerify(vfs, '6-2');
    expect(build.ok ? '' : build.rawLog).toBe('');
    if (!build.ok) return;

    const result = new VerificationRunner().runStage(new SimulationSession(), build.elf, '6-2');
    expect(result.failureDiagnostic?.message ?? '').toBe('');
    expect(result.passed).toBe(true);
    expect(result.scenarios).toHaveLength(3);
  });

  it('rejects 6-2 when firmware blindly echoes non-0x88E1 frames (6-1 raw L2 fixture)', async () => {
    const registry = new CurriculumRegistry();
    const fixture61 = buildGoldenFixtureForStage('6-1', registry);
    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('6-2'),
      playerFiles: fixture61.playerFiles,
    });
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const build = await engine.buildVerify(vfs, '6-2');
    expect(build.ok ? '' : build.rawLog).toBe('');
    if (!build.ok) return;

    const result = new VerificationRunner().runStage(new SimulationSession(), build.elf, '6-2');
    expect(result.passed).toBe(false);
  });
});
