import { describe, expect, it } from 'vitest';
import {
  SPOTLIGHT_STEPS,
  advanceSpotlightStep,
  completeSpotlightTour,
  createInitialSpotlightState,
  goToPreviousSpotlightStep,
  hideSpotlightTour,
  resumeSpotlightTour,
  startSpotlightSteps,
} from '../../src/renderer/workbench/spotlightWalkthroughModel';

describe('spotlightWalkthroughModel', () => {
  it('initializes Stage 0-1 uncleared in welcome phase and others as completed/hidden', () => {
    expect(createInitialSpotlightState('0-1', false)).toEqual({
      stageId: '0-1',
      phase: 'welcome',
      currentStepIndex: 0,
      isVisible: true,
    });

    expect(createInitialSpotlightState('0-1', true)).toEqual({
      stageId: '0-1',
      phase: 'completed',
      currentStepIndex: 7,
      isVisible: false,
    });

    expect(createInitialSpotlightState('1-1', false)).toEqual({
      stageId: '1-1',
      phase: 'completed',
      currentStepIndex: 7,
      isVisible: false,
    });
  });

  it('defines the 7-step Stage 0-1 walkthrough sequence', () => {
    expect(SPOTLIGHT_STEPS.map((step) => step.id)).toEqual([
      'inspect-target-led',
      'read-briefing',
      'open-gpio-doc',
      'inspect-gpio-pin1',
      'write-pin1-code',
      'run-sandbox',
      'submit-verify',
    ]);
  });

  it('transitions welcome -> 7 steps -> completed, and supports prev back to welcome', () => {
    let state = createInitialSpotlightState('0-1', false);

    // Mismatched auto-advance while in welcome phase is ignored
    expect(advanceSpotlightStep(state, 'open-gpio-doc')).toEqual(state);

    // Start steps from welcome card
    state = startSpotlightSteps(state);
    expect(state).toEqual({
      stageId: '0-1',
      phase: 'steps',
      currentStepIndex: 0,
      isVisible: true,
    });

    // Prev from step 0 returns to welcome card
    state = goToPreviousSpotlightStep(state);
    expect(state.phase).toBe('welcome');
    expect(state.currentStepIndex).toBe(0);
    expect(state.isVisible).toBe(true);

    // Walk forward through all 7 steps
    state = startSpotlightSteps(state);
    const expectedIds = [
      'inspect-target-led',
      'read-briefing',
      'open-gpio-doc',
      'inspect-gpio-pin1',
      'write-pin1-code',
      'run-sandbox',
      'submit-verify',
    ] as const;

    for (let i = 0; i < expectedIds.length; i += 1) {
      expect(SPOTLIGHT_STEPS[state.currentStepIndex]?.id).toBe(expectedIds[i]);
      state = advanceSpotlightStep(state, expectedIds[i]);
    }

    expect(state).toEqual({
      stageId: '0-1',
      phase: 'completed',
      currentStepIndex: 7,
      isVisible: false,
    });
  });

  it('preserves phase and step index across hide/resume and restarts at welcome after completion', () => {
    const atWelcome = createInitialSpotlightState('0-1', false);
    const hiddenWelcome = hideSpotlightTour(atWelcome);
    expect(hiddenWelcome).toEqual({
      stageId: '0-1',
      phase: 'welcome',
      currentStepIndex: 0,
      isVisible: false,
    });
    expect(resumeSpotlightTour(hiddenWelcome)).toEqual({
      stageId: '0-1',
      phase: 'welcome',
      currentStepIndex: 0,
      isVisible: true,
    });

    let atStep2 = startSpotlightSteps(atWelcome);
    atStep2 = advanceSpotlightStep(atStep2, 'inspect-target-led');
    atStep2 = advanceSpotlightStep(atStep2, 'read-briefing');
    const hiddenStep2 = hideSpotlightTour(atStep2);
    expect(hiddenStep2).toEqual({
      stageId: '0-1',
      phase: 'steps',
      currentStepIndex: 2,
      isVisible: false,
    });
    expect(resumeSpotlightTour(hiddenStep2)).toEqual({
      stageId: '0-1',
      phase: 'steps',
      currentStepIndex: 2,
      isVisible: true,
    });

    const completed = completeSpotlightTour(atStep2);
    expect(completed).toEqual({
      stageId: '0-1',
      phase: 'completed',
      currentStepIndex: 7,
      isVisible: false,
    });
    expect(resumeSpotlightTour(completed)).toEqual({
      stageId: '0-1',
      phase: 'welcome',
      currentStepIndex: 0,
      isVisible: true,
    });
  });
});
