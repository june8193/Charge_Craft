import {
  DEFAULT_STAGE_ID,
  normalizeStageId,
  type StageDefinition,
} from '../../core/curriculum/curriculumData';

export type StageGoalCategory = 'normal' | 'bonus' | 'cert';

export interface StageGoalDialogViewModel {
  stageId: string;
  category: StageGoalCategory;
  categoryBadge: string;
  isCleared: boolean;
  clearedBadge: string | null;
  ctaLabel: string;
  headline: string;
  oneLiner: string;
  bullets: readonly string[];
  goal: string;
}

export interface StageGoalDialogState {
  stageId: string | null;
  isOpen: boolean;
}

export const INITIAL_STAGE_GOAL_DIALOG_STATE: StageGoalDialogState = {
  stageId: null,
  isOpen: false,
};

/**
 * Transitions dialog state when entering a stage.
 * Stage 0-1 keeps its dedicated SpotlightOverlay and never opens StageGoalDialog.
 */
export function openStageGoalDialog(stageId: string): StageGoalDialogState {
  const normalizedId = normalizeStageId(stageId);
  if (normalizedId === DEFAULT_STAGE_ID) {
    return INITIAL_STAGE_GOAL_DIALOG_STATE;
  }
  return {
    stageId: normalizedId,
    isOpen: true,
  };
}

/**
 * Closes an open StageGoalDialog while preserving referential equality when already closed.
 */
export function closeStageGoalDialog(state: StageGoalDialogState): StageGoalDialogState {
  if (!state.isOpen) {
    return state;
  }
  return {
    ...state,
    isOpen: false,
  };
}

function classifyStageCategory(stageId: string): StageGoalCategory {
  if (/^b\d+$/i.test(stageId)) {
    return 'bonus';
  }
  if (/^ch\d+-cert$/i.test(stageId)) {
    return 'cert';
  }
  return 'normal';
}

function formatChapterNumber(chapterId: string): string {
  const match = /^ch(\d+)$/i.exec(chapterId);
  return match ? match[1] : chapterId.toUpperCase();
}

function formatCategoryBadge(stageId: string, chapterId: string, category: StageGoalCategory): string {
  if (category === 'bonus') {
    return `Stage ${stageId} · BONUS`;
  }
  if (category === 'cert') {
    return `Stage ${stageId} · CERT`;
  }
  return `Stage ${stageId} · CH ${formatChapterNumber(chapterId)}`;
}

/**
 * Builds the presentation view model for StageGoalDialog from a StageDefinition and clear status.
 */
export function buildStageGoalDialogViewModel(
  stage: StageDefinition,
  isCleared: boolean,
): StageGoalDialogViewModel {
  const category = classifyStageCategory(stage.id);
  const intro = stage.intro;
  return {
    stageId: stage.id,
    category,
    categoryBadge: formatCategoryBadge(stage.id, stage.chapterId, category),
    isCleared,
    clearedBadge: isCleared ? 'CLEARED' : null,
    ctaLabel: isCleared ? '확인' : '미션 시작하기 →',
    headline: intro?.headline ?? stage.title,
    oneLiner: intro?.oneLiner ?? stage.briefing.summary,
    bullets: intro?.bullets ?? stage.briefing.constraints.slice(0, 3),
    goal: intro?.goal ?? stage.briefing.summary,
  };
}
