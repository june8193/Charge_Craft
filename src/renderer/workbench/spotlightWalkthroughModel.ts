export type SpotlightPhase = 'welcome' | 'steps' | 'completed';

export type SpotlightStepId =
  | 'inspect-target-led'
  | 'read-briefing'
  | 'open-gpio-doc'
  | 'inspect-gpio-pin1'
  | 'write-pin1-code'
  | 'run-sandbox'
  | 'submit-verify';

export interface SpotlightWalkthroughState {
  stageId: string;
  phase: SpotlightPhase;
  currentStepIndex: number; // 0..6 when phase === 'steps'
  isVisible: boolean; // 투어 숨기기 / 다시 켜기 토글
}

export interface SpotlightStepMeta {
  readonly id: SpotlightStepId;
  readonly title: string;
  readonly description: string;
  readonly targetSelectors: readonly string[];
  readonly requiresNextButton?: boolean;
  readonly supportsSplitToggle?: boolean;
}

export const SPOTLIGHT_STAGE_ID = '0-1';

export const SPOTLIGHT_STEPS: readonly SpotlightStepMeta[] = [
  {
    id: 'inspect-target-led',
    title: '1. 목표 부품 STATUS LED 확인',
    description:
      '오른쪽 Testbed의 STATUS LED (Pin 1)를 눈으로 확인하세요. 가상 MCU의 GPIO Pin 1을 제어해 이 LED를 켜는 것이 첫 번째 미션입니다.',
    targetSelectors: [
      '[data-testid="testbed-led-status"]',
      '[data-testid="pcb-part-status-led"]',
      '[data-testid="right-sidebar-edge-tab"]',
    ],
    requiresNextButton: true,
  },
  {
    id: 'read-briefing',
    title: '2. 미션 브리핑 전체 읽기',
    description:
      '왼쪽 Mission Briefing에서 목표와 제약 조건을 읽어보세요. 어떤 레지스터와 비트를 설정해야 하는지 확인하기 위해 GPIO 데이터시트를 열람해야 합니다.',
    targetSelectors: [
      '[data-testid="mission-briefing-panel"]',
      '[data-testid="activity-bar-briefing"]',
    ],
    requiresNextButton: true,
  },
  {
    id: 'open-gpio-doc',
    title: '3. GPIO 데이터시트 바로가기 클릭',
    description:
      '미션 브리핑 하단의 「GPIO 데이터시트 바로가기」 버튼을 눌러 Pin 1 레지스터 문서를 열어보세요.',
    targetSelectors: [
      '[data-testid="briefing-gpio-doc-btn"]',
      '[data-testid="activity-bar-briefing"]',
    ],
  },
  {
    id: 'inspect-gpio-pin1',
    title: '4. 데이터시트 Pin 1 확인',
    description:
      'GPIO DIR · OUT 레지스터와 32-bit 시각 다이어그램에서 Pin 1 (STATUS LED, 1u << 1) 위치를 확인한 뒤 다음 단계로 이동하세요.',
    targetSelectors: [
      '[data-testid="gpio-bit-diagram-DIR"]',
      '[data-testid="editor-doc-view-primary"]',
      '.cc-editor-doc-view',
    ],
    requiresNextButton: true,
    supportsSplitToggle: true,
  },
  {
    id: 'write-pin1-code',
    title: '5. 에디터 Pin 1 코드 2줄 작성',
    description:
      'src/main.c의 tutorial_turn_on_status_led() 함수 안에 Pin 1 방향 설정(GPIO_DIR |= (1u << 1);)과 출력 ON(GPIO_OUT |= (1u << 1);) 2줄을 작성하세요.',
    targetSelectors: ['[data-testid="codemirror-editor"]'],
    supportsSplitToggle: true,
  },
  {
    id: 'run-sandbox',
    title: '6. Sandbox Run으로 LED 점등 확인',
    description:
      '오른쪽 Testbed의 「Sandbox Run」 버튼을 눌러 내 코드가 가상 MCU에서 실행되며 STATUS LED (Pin 1)가 켜지는지 확인하세요.',
    targetSelectors: [
      '[data-testid="sandbox-run-btn"]',
      '[data-testid="right-sidebar-edge-tab"]',
    ],
  },
  {
    id: 'submit-verify',
    title: '7. Verify로 자동 채점 통과 및 Stage 1-1 해금',
    description:
      '이제 Testbed의 「Verify」 버튼을 눌러 자동 채점을 통과하고 Stage 1-1을 해금하세요!',
    targetSelectors: [
      '[data-testid="verify-btn"]',
      '[data-testid="right-sidebar-edge-tab"]',
    ],
  },
];

export function createInitialSpotlightState(
  stageId: string,
  isStageCleared = false,
): SpotlightWalkthroughState {
  if (stageId !== SPOTLIGHT_STAGE_ID || isStageCleared) {
    return {
      stageId,
      phase: 'completed',
      currentStepIndex: SPOTLIGHT_STEPS.length,
      isVisible: false,
    };
  }
  return {
    stageId,
    phase: 'welcome',
    currentStepIndex: 0,
    isVisible: true,
  };
}

export function startSpotlightSteps(
  state: SpotlightWalkthroughState,
): SpotlightWalkthroughState {
  if (state.stageId !== SPOTLIGHT_STAGE_ID) {
    return state;
  }
  return {
    ...state,
    phase: 'steps',
    currentStepIndex: 0,
    isVisible: true,
  };
}

export function advanceSpotlightStep(
  state: SpotlightWalkthroughState,
  expectedStepId?: SpotlightStepId,
): SpotlightWalkthroughState {
  if (state.stageId !== SPOTLIGHT_STAGE_ID) {
    return state;
  }
  if (state.phase === 'welcome') {
    return expectedStepId ? state : startSpotlightSteps(state);
  }
  if (state.phase !== 'steps' || state.currentStepIndex >= SPOTLIGHT_STEPS.length) {
    return state;
  }
  const currentStep = SPOTLIGHT_STEPS[state.currentStepIndex];
  if (expectedStepId && currentStep.id !== expectedStepId) {
    return state;
  }
  const nextIndex = state.currentStepIndex + 1;
  if (nextIndex >= SPOTLIGHT_STEPS.length) {
    return {
      ...state,
      phase: 'completed',
      currentStepIndex: SPOTLIGHT_STEPS.length,
      isVisible: false,
    };
  }
  return {
    ...state,
    phase: 'steps',
    currentStepIndex: nextIndex,
    isVisible: state.isVisible,
  };
}

export function goToPreviousSpotlightStep(
  state: SpotlightWalkthroughState,
): SpotlightWalkthroughState {
  if (state.stageId !== SPOTLIGHT_STAGE_ID) {
    return state;
  }
  if (state.phase === 'welcome') {
    return state;
  }
  if (state.phase === 'steps' && state.currentStepIndex <= 0) {
    return {
      ...state,
      phase: 'welcome',
      currentStepIndex: 0,
      isVisible: true,
    };
  }
  return {
    ...state,
    phase: 'steps',
    currentStepIndex: Math.min(state.currentStepIndex - 1, SPOTLIGHT_STEPS.length - 1),
    isVisible: true,
  };
}

export function completeSpotlightTour(
  state: SpotlightWalkthroughState,
): SpotlightWalkthroughState {
  if (state.stageId !== SPOTLIGHT_STAGE_ID) {
    return state;
  }
  return {
    ...state,
    phase: 'completed',
    currentStepIndex: SPOTLIGHT_STEPS.length,
    isVisible: false,
  };
}

export function hideSpotlightTour(
  state: SpotlightWalkthroughState,
): SpotlightWalkthroughState {
  return {
    ...state,
    isVisible: false,
  };
}

export function resumeSpotlightTour(
  state: SpotlightWalkthroughState,
): SpotlightWalkthroughState {
  if (state.stageId !== SPOTLIGHT_STAGE_ID) {
    return state;
  }
  if (state.phase === 'completed' || state.currentStepIndex >= SPOTLIGHT_STEPS.length) {
    return {
      stageId: SPOTLIGHT_STAGE_ID,
      phase: 'welcome',
      currentStepIndex: 0,
      isVisible: true,
    };
  }
  return {
    ...state,
    isVisible: true,
  };
}

/**
 * Checks whether src/main.c in Stage 0-1 has been edited beyond the starter stub
 * to include both GPIO_DIR and GPIO_OUT statements inside tutorial_turn_on_status_led.
 */
export function hasStage01Pin1Code(mainCContent: string): boolean {
  const fnIndex = mainCContent.indexOf('tutorial_turn_on_status_led');
  if (fnIndex < 0) {
    return false;
  }
  const bodySlice = mainCContent.slice(fnIndex);
  const withoutComments = bodySlice
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
  const hasDirWrite = /\bGPIO_DIR\b\s*(?:\|=|&=|\^=|=)/.test(withoutComments);
  const hasOutWrite = /\bGPIO_OUT\b\s*(?:\|=|&=|\^=|=)/.test(withoutComments);
  return hasDirWrite && hasOutWrite;
}

export interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

export type ClippedTargetVisibility = 'visible' | 'clipped' | 'out-of-bounds';

export interface ClippedSpotlightRect {
  visibility: ClippedTargetVisibility;
  cutoutRect: RectBox | null;
  anchorRect: RectBox;
}

export function computeClippedSpotlightRect(
  targetRect: RectBox,
  containerRect: RectBox | null,
  padding = 6,
  minVisibleSize = 12,
): ClippedSpotlightRect {
  const paddedRect: RectBox = {
    top: Math.max(0, targetRect.top - padding),
    left: Math.max(0, targetRect.left - padding),
    width: Math.max(24, targetRect.width + padding * 2),
    height: Math.max(24, targetRect.height + padding * 2),
  };

  if (!containerRect || containerRect.width <= 0 || containerRect.height <= 0) {
    return {
      visibility: 'visible',
      cutoutRect: paddedRect,
      anchorRect: paddedRect,
    };
  }

  const containerRight = containerRect.left + containerRect.width;
  const containerBottom = containerRect.top + containerRect.height;
  const targetRight = targetRect.left + targetRect.width;
  const targetBottom = targetRect.top + targetRect.height;

  const interLeft = Math.max(targetRect.left, containerRect.left);
  const interTop = Math.max(targetRect.top, containerRect.top);
  const interRight = Math.min(targetRight, containerRight);
  const interBottom = Math.min(targetBottom, containerBottom);
  const interWidth = interRight - interLeft;
  const interHeight = interBottom - interTop;

  const minW = Math.min(minVisibleSize, Math.max(1, targetRect.width));
  const minH = Math.min(minVisibleSize, Math.max(1, targetRect.height));

  if (interWidth < minW || interHeight < minH) {
    return {
      visibility: 'out-of-bounds',
      cutoutRect: null,
      anchorRect: containerRect,
    };
  }

  const paddedRight = paddedRect.left + paddedRect.width;
  const paddedBottom = paddedRect.top + paddedRect.height;

  const clippedLeft = Math.max(paddedRect.left, containerRect.left, 0);
  const clippedTop = Math.max(paddedRect.top, containerRect.top, 0);
  const clippedRight = Math.min(paddedRight, containerRight);
  const clippedBottom = Math.min(paddedBottom, containerBottom);

  const cutoutRect: RectBox = {
    top: clippedTop,
    left: clippedLeft,
    width: Math.max(0, clippedRight - clippedLeft),
    height: Math.max(0, clippedBottom - clippedTop),
  };

  const isTargetFullyInside =
    targetRect.left >= containerRect.left &&
    targetRect.top >= containerRect.top &&
    targetRight <= containerRight &&
    targetBottom <= containerBottom;

  return {
    visibility: isTargetFullyInside ? 'visible' : 'clipped',
    cutoutRect,
    anchorRect: cutoutRect,
  };
}

export interface TooltipPosition {
  top: number;
  left: number;
  placement: 'top' | 'bottom' | 'left' | 'right';
}

function rectIntersectionArea(a: RectBox, b: RectBox): number {
  const interLeft = Math.max(a.left, b.left);
  const interTop = Math.max(a.top, b.top);
  const interRight = Math.min(a.left + a.width, b.left + b.width);
  const interBottom = Math.min(a.top + a.height, b.top + b.height);
  const interWidth = Math.max(0, interRight - interLeft);
  const interHeight = Math.max(0, interBottom - interTop);
  return interWidth * interHeight;
}

export function clampTooltipPosition(
  targetRect: RectBox,
  tooltipSize: { width: number; height: number },
  viewportSize: { width: number; height: number },
  gap = 12,
  margin = 12,
): TooltipPosition {
  const vw = Math.max(320, viewportSize.width);
  const vh = Math.max(240, viewportSize.height);
  const tw = Math.min(tooltipSize.width, vw - margin * 2);
  const th = Math.min(tooltipSize.height, vh - margin * 2);

  const candidates: Array<{ placement: TooltipPosition['placement']; top: number; left: number }> = [
    { placement: 'bottom', top: targetRect.top + targetRect.height + gap, left: targetRect.left },
    { placement: 'top', top: targetRect.top - th - gap, left: targetRect.left },
    { placement: 'right', top: targetRect.top, left: targetRect.left + targetRect.width + gap },
    { placement: 'left', top: targetRect.top, left: targetRect.left - tw - gap },
  ];

  let best: TooltipPosition = {
    top: margin,
    left: margin,
    placement: 'bottom',
  };
  let bestOverlap = Number.POSITIVE_INFINITY;

  for (const candidate of candidates) {
    const clampedLeft = Math.max(margin, Math.min(candidate.left, vw - tw - margin));
    const clampedTop = Math.max(margin, Math.min(candidate.top, vh - th - margin));
    const overlap = rectIntersectionArea(
      { top: clampedTop, left: clampedLeft, width: tw, height: th },
      targetRect,
    );
    if (overlap < bestOverlap) {
      bestOverlap = overlap;
      best = {
        top: clampedTop,
        left: clampedLeft,
        placement: candidate.placement,
      };
      if (overlap === 0) {
        break;
      }
    }
  }

  return best;
}
