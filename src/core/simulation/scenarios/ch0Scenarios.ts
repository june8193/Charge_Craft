import type { HarnessScenarioMeta } from './types';

const STAGE_0_1_SCENARIOS: readonly HarnessScenarioMeta[] = [
  {
    id: 1,
    name: 'Pin 1 DIR 출력 설정 및 인접 비트 보존',
    summary: 'tutorial_turn_on_status_led()는 GPIO_DIR의 Pin 1 비트를 1로 설정하면서 기존 인접 비트를 보존해야 합니다.',
    manualSectionId: 'mcu-gpio',
  },
  {
    id: 2,
    name: 'Pin 1 STATUS_LED ON',
    summary: 'tutorial_turn_on_status_led()는 GPIO_OUT의 Pin 1(STATUS_LED) 비트를 1로 설정하면서 인접 비트를 보존해야 합니다.',
    manualSectionId: 'mcu-gpio',
  },
];

export const CH0_HARNESS_SCENARIOS: Readonly<Record<string, readonly HarnessScenarioMeta[]>> = {
  '0-1': STAGE_0_1_SCENARIOS,
};
