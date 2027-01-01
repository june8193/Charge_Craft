import { describe, expect, it } from 'vitest';
import { getStageCatalog } from '../../src/core/curriculum/CurriculumRegistry';
import { getStageVerificationScenarios } from '../../src/core/simulation/VerificationRunner';
import {
  HARNESS_SCENARIOS_BY_STAGE,
  PHYSICAL_SCENARIOS_BY_STAGE,
  getDefaultPhysicalScenarios,
  getHarnessScenarios,
  type HarnessScenarioMeta,
  type PhysicalPinScenario,
} from '../../src/core/simulation/scenarios';

describe('Chapter Verification Scenario catalogs', () => {
  const catalogStages = getStageCatalog();
  const harnessStages = catalogStages.filter((stage) => stage.verifyKind !== 'makefile');
  const physicalStages = catalogStages.filter((stage) => stage.verifyKind === 'makefile');

  it('registers an explicit scenario catalog entry for every stage in CurriculumRegistry with no drift', () => {
    expect(catalogStages).toHaveLength(40);
    expect(new Set(Object.keys(HARNESS_SCENARIOS_BY_STAGE))).toEqual(
      new Set(harnessStages.map((stage) => stage.id)),
    );
    expect(new Set(Object.keys(PHYSICAL_SCENARIOS_BY_STAGE))).toEqual(
      new Set(physicalStages.map((stage) => stage.id)),
    );
  });

  it('contains contiguous IDs and non-empty metadata across all 40 stages', () => {
    for (const stage of catalogStages) {
      const isPhysical = stage.verifyKind === 'makefile';
      const scenarios: readonly (HarnessScenarioMeta | PhysicalPinScenario)[] = isPhysical
        ? getDefaultPhysicalScenarios(stage.id)
        : getHarnessScenarios(stage.id);
      expect(scenarios.length, `expected scenarios for ${stage.id}`).toBeGreaterThan(0);
      expect(scenarios.map((s) => s.id)).toEqual(scenarios.map((_, idx) => idx + 1));
      for (const scenario of scenarios) {
        expect(scenario.name.trim().length, `empty name in ${stage.id}#${scenario.id}`).toBeGreaterThan(0);
        expect(scenario.summary.trim().length, `empty summary in ${stage.id}#${scenario.id}`).toBeGreaterThan(0);
        expect(
          scenario.manualSectionId.trim().length,
          `empty manualSectionId in ${stage.id}#${scenario.id}`,
        ).toBeGreaterThan(0);
        if ('steps' in scenario) {
          expect(scenario.steps.length, `no steps in ${stage.id}#${scenario.id}`).toBeGreaterThan(0);
          for (const step of scenario.steps) {
            expect(step.runCycles, `invalid runCycles in ${stage.id}#${scenario.id}`).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it('normalizes legacy stage aliases and preserves fallback scenario resolution', () => {
    expect(getHarnessScenarios('2-5')).toBe(getHarnessScenarios('ch2-cert'));
    expect(getDefaultPhysicalScenarios('3-4')).toBe(getDefaultPhysicalScenarios('ch3-cert'));
    expect(getDefaultPhysicalScenarios('4-4')).toBe(getDefaultPhysicalScenarios('ch4-cert'));
    expect(getDefaultPhysicalScenarios('5-4')).toBe(getDefaultPhysicalScenarios('ch5-cert'));
    expect(getDefaultPhysicalScenarios('6-4')).toBe(getDefaultPhysicalScenarios('ch6-cert'));

    expect(getHarnessScenarios('unknown-stage')).toBe(HARNESS_SCENARIOS_BY_STAGE['1-2']);
    expect(getDefaultPhysicalScenarios('unknown-stage').length).toBeGreaterThan(0);
    expect(getDefaultPhysicalScenarios('unknown-stage')[0]?.name).toBe(
      'TIM0 1 kHz CP PWM 및 State C 충전 허가',
    );
  });

  it('serves identical scenario id/name lists through getStageVerificationScenarios for all 40 stages', () => {
    for (const stage of catalogStages) {
      const expectedSource =
        stage.verifyKind === 'makefile'
          ? getDefaultPhysicalScenarios(stage.id)
          : getHarnessScenarios(stage.id);
      expect(getStageVerificationScenarios(stage.id)).toEqual(
        expectedSource.map((scenario) => ({ id: scenario.id, name: scenario.name })),
      );
    }
  });
});
