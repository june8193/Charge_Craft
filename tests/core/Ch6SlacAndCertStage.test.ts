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

async function verifyStageWithFixture(stageId: string, fixtureStageId: string) {
  const registry = new CurriculumRegistry();
  const fixture = buildGoldenFixtureForStage(fixtureStageId, registry);
  const vfs = new WorkspaceVfs({
    overlayFiles: getSystemOverlayFilesForStage(stageId),
    playerFiles: fixture.playerFiles,
  });
  const engine = new BuildEngine(new NativeCompilerToolchain());
  const build = await engine.buildVerify(vfs, stageId);
  expect(build.ok ? '' : build.rawLog).toBe('');
  if (!build.ok) {
    throw new Error(`Build failed for ${stageId}`);
  }
  return new VerificationRunner().runStage(new SimulationSession(), build.elf, stageId);
}

describe('Stages 6-3 & ch6-cert: ISO 15118-3 SLAC Initiator & Crosstalk Cert (M7-03)', () => {
  it('registers 6-3 and ch6-cert in stagePolicyCatalog, CurriculumRegistry, techTreeLayout, and capabilities', () => {
    const registry = new CurriculumRegistry();
    expect(registry.getPlayableStageIds()).toContain('6-3');
    expect(registry.getPlayableStageIds()).toContain('ch6-cert');

    const policy63 = getStagePolicy('6-3');
    expect(policy63.isKnown).toBe(true);
    expect(policy63.chapterId).toBe('ch6');
    expect(policy63.regressionGroup).toBe('ch6');
    expect(policy63.buildMode).toBe('makefile_ssot');

    const policyCert = getStagePolicy('ch6-cert');
    expect(policyCert.isKnown).toBe(true);
    expect(policyCert.chapterId).toBe('ch6');
    expect(policyCert.category).toBe('cert');
    expect(policyCert.certLabel).toBe('Ch 6 Cert');

    const caps = getStageCapabilities({ activeStageId: '6-3' });
    expect(caps.plcV2gAnalyzerUnlocked).toBe(true);
    expect(caps.seccSlacControlsUnlocked).toBe(true);

    const layout = computeVerticalTechTreeLayout(registry.getTechTree({}));
    expect(layout.nodes.some((n) => n.node.id === '6-3')).toBe(true);
    expect(layout.nodes.some((n) => n.node.id === 'ch6-cert')).toBe(true);
  });

  it('provides zero-outside-knowledge 6-3 & ch6-cert briefings, SLAC manual section, and concept glossary', () => {
    const registry = new CurriculumRegistry();
    for (const stageId of ['6-3', 'ch6-cert']) {
      const stage = registry.getStage(stageId);
      expect(stage).toBeDefined();
      expect(stage!.defaultManualSectionId).toBe('plc-slac-protocol');

      const hints = registry.getHints(stageId);
      expect(hints).toHaveLength(3);
      for (const hint of hints) {
        expect(hint.penalty).toBe(0);
      }
    }

    const ch6 = TECH_TREE_CHAPTERS.find((c) => c.id === 'ch6');
    expect(ch6).toBeDefined();
    expect(ch6!.nodes.some((n) => n.id === '6-3' && n.requires.includes('6-2'))).toBe(true);
    expect(ch6!.nodes.some((n) => n.id === 'ch6-cert' && n.requires.includes('6-3') && n.isCert)).toBe(true);

    const slacManual = registry.getManualSection('plc-slac-protocol');
    expect(slacManual).toBeDefined();
    expect(slacManual!.unlockedFromStage).toBe('6-3');
    expect(slacManual!.mermaidDiagrams?.length).toBeGreaterThan(0);
    const bodyText = [slacManual!.title, slacManual!.summary, ...slacManual!.paragraphs].join('\n');
    expect(bodyText).toContain('0x6064');
    expect(bodyText).toContain('0x6065');
    expect(bodyText).toContain('0x606E');
    expect(bodyText).toContain('0x607D');
    expect(bodyText).toContain('C_EV_match_MNBC');

    const slacConcept = CONCEPT_GLOSSARY.find((c) => c.relatedManualSectionId === 'plc-slac-protocol');
    expect(slacConcept).toBeDefined();
  });

  it('passes 6-3 verification scenarios (nominal SLAC -> LINK_UP, timeout retry, AC non-regression)', { timeout: 15000 }, async () => {
    const result = await verifyStageWithFixture('6-3', '6-3');
    expect(result.failureDiagnostic?.message ?? '').toBe('');
    expect(result.passed).toBe(true);
    expect(result.scenarios).toHaveLength(3);
  });

  it('rejects 6-3 when using 6-2 fixture without SLAC initiator', { timeout: 15000 }, async () => {
    const result = await verifyStageWithFixture('6-3', '6-2');
    expect(result.passed).toBe(false);
  });

  it('passes ch6-cert verification scenarios (crosstalk exclusion, timeout retry, unplug & new RunID re-match, AC non-regression)', { timeout: 15000 }, async () => {
    const result = await verifyStageWithFixture('ch6-cert', 'ch6-cert');
    expect(result.failureDiagnostic?.message ?? '').toBe('');
    expect(result.passed).toBe(true);
    expect(result.scenarios).toHaveLength(4);
  });
});
