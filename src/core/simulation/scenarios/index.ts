import { normalizeStageId } from '../../curriculum/curriculumData';
import { CH0_HARNESS_SCENARIOS } from './ch0Scenarios';
import { CH1_HARNESS_SCENARIOS } from './ch1Scenarios';
import { CH2_HARNESS_SCENARIOS } from './ch2Scenarios';
import { CH3_PHYSICAL_SCENARIOS, DEFAULT_CH3_PHYSICAL_SCENARIOS } from './ch3Scenarios';
import { CH4_HARNESS_SCENARIOS, CH4_PHYSICAL_SCENARIOS } from './ch4Scenarios';
import { CH5_PHYSICAL_SCENARIOS } from './ch5Scenarios';
import { CH6_PHYSICAL_SCENARIOS } from './ch6Scenarios';
import { CH7_PHYSICAL_SCENARIOS } from './ch7Scenarios';
import { CH8_PHYSICAL_SCENARIOS } from './ch8Scenarios';
import type { HarnessScenarioMeta, PhysicalPinScenario } from './types';

export type {
  HarnessScenarioMeta,
  PhysicalPinInputState,
  PhysicalPinObservation,
  PhysicalPinScenario,
  PhysicalPinStep,
  PhysicalPinTim0Expectation,
} from './types';

export const HARNESS_SCENARIOS_BY_STAGE: Readonly<Record<string, readonly HarnessScenarioMeta[]>> = {
  ...CH0_HARNESS_SCENARIOS,
  ...CH1_HARNESS_SCENARIOS,
  ...CH2_HARNESS_SCENARIOS,
  ...CH4_HARNESS_SCENARIOS,
};

export const PHYSICAL_SCENARIOS_BY_STAGE: Readonly<
  Record<string, readonly PhysicalPinScenario[]>
> = {
  ...CH3_PHYSICAL_SCENARIOS,
  ...CH4_PHYSICAL_SCENARIOS,
  ...CH5_PHYSICAL_SCENARIOS,
  ...CH6_PHYSICAL_SCENARIOS,
  ...CH7_PHYSICAL_SCENARIOS,
  ...CH8_PHYSICAL_SCENARIOS,
};

const DEFAULT_HARNESS_SCENARIOS = CH1_HARNESS_SCENARIOS['1-2'];

export function getHarnessScenarios(stageId: string): readonly HarnessScenarioMeta[] {
  return HARNESS_SCENARIOS_BY_STAGE[normalizeStageId(stageId)] ?? DEFAULT_HARNESS_SCENARIOS;
}

export function getDefaultPhysicalScenarios(stageId: string): readonly PhysicalPinScenario[] {
  return (
    PHYSICAL_SCENARIOS_BY_STAGE[normalizeStageId(stageId)] ?? DEFAULT_CH3_PHYSICAL_SCENARIOS
  );
}
