import { describe, expect, it } from 'vitest';
import {
  SPOTLIGHT_STEPS,
  advanceSpotlightStep,
  clampTooltipPosition,
  completeSpotlightTour,
  computeClippedSpotlightRect,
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

  it('computes visible, clipped, and out-of-bounds spotlight rects against a scroll container', () => {
    const container = { top: 80, left: 48, width: 260, height: 300 }; // bottom: 380, right: 308

    // 1. Fully visible inside container
    const visibleTarget = { top: 150, left: 70, width: 200, height: 36 };
    const visibleRes = computeClippedSpotlightRect(visibleTarget, container, 6);
    expect(visibleRes).toEqual({
      visibility: 'visible',
      cutoutRect: { top: 144, left: 64, width: 212, height: 48 },
      anchorRect: { top: 144, left: 64, width: 212, height: 48 },
    });

    // 2. Partially clipped at bottom edge of container (target 360..396 vs container bottom 380)
    const bottomClippedTarget = { top: 360, left: 70, width: 200, height: 36 };
    const bottomClippedRes = computeClippedSpotlightRect(bottomClippedTarget, container, 6);
    expect(bottomClippedRes.visibility).toBe('clipped');
    expect(bottomClippedRes.cutoutRect).toEqual({
      top: 354,
      left: 64,
      width: 212,
      height: 26, // 380 - 354 = 26 (clamped to container bottom)
    });
    expect(bottomClippedRes.anchorRect).toEqual(bottomClippedRes.cutoutRect);

    // 3. Partially clipped at top edge of container (target 64..100 vs container top 80)
    const topClippedTarget = { top: 64, left: 70, width: 200, height: 36 };
    const topClippedRes = computeClippedSpotlightRect(topClippedTarget, container, 6);
    expect(topClippedRes.visibility).toBe('clipped');
    expect(topClippedRes.cutoutRect).toEqual({
      top: 80,
      left: 64,
      width: 212,
      height: 26, // (100 + 6) - 80 = 26 (clamped to container top)
    });

    // 4. Completely out-of-bounds below container
    const belowTarget = { top: 410, left: 70, width: 200, height: 36 };
    const belowRes = computeClippedSpotlightRect(belowTarget, container, 6);
    expect(belowRes).toEqual({
      visibility: 'out-of-bounds',
      cutoutRect: null,
      anchorRect: container,
    });

    // 5. Barely overlapping below minimum visibility threshold (< 12px) -> out-of-bounds
    const sliverTarget = { top: 372, left: 70, width: 200, height: 36 }; // 8px inside
    const sliverRes = computeClippedSpotlightRect(sliverTarget, container, 6, 12);
    expect(sliverRes.visibility).toBe('out-of-bounds');
    expect(sliverRes.cutoutRect).toBeNull();
    expect(sliverRes.anchorRect).toEqual(container);

    // 6. Null container falls back to padded visible rect
    const noContainerRes = computeClippedSpotlightRect(visibleTarget, null, 6);
    expect(noContainerRes).toEqual({
      visibility: 'visible',
      cutoutRect: { top: 144, left: 64, width: 212, height: 48 },
      anchorRect: { top: 144, left: 64, width: 212, height: 48 },
    });
  });

  it('places Step 4 and Step 5 tooltips without overlapping cutout or clipping 1440x816 viewport', () => {
    const viewport = { width: 1440, height: 816 };
    const tooltipSize = { width: 316, height: 248 };

    // Step 4: 32-bit bit diagram in center pane, not enough room below -> places above with zero overlap
    const bitDiagramBelowTight = { top: 400, left: 320, width: 760, height: 200 };
    const posAbove = clampTooltipPosition(bitDiagramBelowTight, tooltipSize, viewport);
    expect(posAbove.placement).toBe('top');
    expect(posAbove.top + tooltipSize.height).toBeLessThanOrEqual(bitDiagramBelowTight.top);
    expect(posAbove.top + tooltipSize.height).toBeLessThanOrEqual(viewport.height - 12);

    // Step 4: tall diagram where neither below nor above fits -> places right with zero overlap
    const bitDiagramTall = { top: 240, left: 320, width: 760, height: 380 };
    const posRightDiagram = clampTooltipPosition(bitDiagramTall, tooltipSize, viewport);
    expect(posRightDiagram.placement).toBe('right');
    expect(posRightDiagram.left).toBeGreaterThanOrEqual(bitDiagramTall.left + bitDiagramTall.width);
    expect(posRightDiagram.top + tooltipSize.height).toBeLessThanOrEqual(viewport.height - 12);

    // Step 5: CodeMirror editor occupying center pane (1440x816, 340px right sidebar) -> places right, zero overlap
    const editorRect = { top: 108, left: 304, width: 796, height: 684 };
    const posEditor = clampTooltipPosition(editorRect, tooltipSize, viewport);
    expect(posEditor.placement).toBe('right');
    expect(posEditor.left).toBeGreaterThanOrEqual(editorRect.left + editorRect.width);
    expect(posEditor.top + tooltipSize.height).toBeLessThanOrEqual(viewport.height - 12);

    // Step 5 fallback when right sidebar is narrower (280px) -> picks a side placement (left/right) with minimal overlap, never 'bottom' over editor, never clips viewport
    const wideEditorRect = { top: 108, left: 304, width: 856, height: 684 };
    const posWideEditor = clampTooltipPosition(wideEditorRect, tooltipSize, viewport);
    expect(['left', 'right']).toContain(posWideEditor.placement);
    expect(posWideEditor.top + tooltipSize.height).toBeLessThanOrEqual(viewport.height - 12);
    expect(posWideEditor.left + tooltipSize.width).toBeLessThanOrEqual(viewport.width - 12);
  });
});
