import { describe, expect, it } from 'vitest';
import { STAGE_DEFINITIONS, type StageIntroMeta } from '../../src/core/curriculum/curriculumData';
import {
  INITIAL_STAGE_GOAL_DIALOG_STATE,
  buildStageGoalDialogViewModel,
  closeStageGoalDialog,
  openStageGoalDialog,
} from '../../src/renderer/workbench/stageGoalDialogModel';

describe('StageDefinition intro contract', () => {
  it('defines intro metadata (headline, oneLiner, bullets, goal) for representative stages 1-1 and ch1-cert', () => {
    for (const stageId of ['1-1', 'ch1-cert'] as const) {
      const stage = STAGE_DEFINITIONS[stageId];
      expect(stage).toBeDefined();
      const intro: StageIntroMeta | undefined = stage.intro;
      expect(intro).toBeDefined();
      expect(intro!.headline.trim().length).toBeGreaterThan(0);
      expect(intro!.oneLiner.trim().length).toBeGreaterThan(0);
      expect(intro!.bullets.length).toBe(3);
      for (const bullet of intro!.bullets) {
        expect(bullet.trim().length).toBeGreaterThan(0);
      }
      expect(intro!.goal.trim().length).toBeGreaterThan(0);
    }
  });
});

describe('stageGoalDialogModel state transitions', () => {
  it('does not open when entering stage 0-1, opens on 1-1 or higher, and closes cleanly', () => {
    expect(INITIAL_STAGE_GOAL_DIALOG_STATE).toEqual({ stageId: null, isOpen: false });

    expect(openStageGoalDialog('0-1')).toEqual({ stageId: null, isOpen: false });

    const opened = openStageGoalDialog('1-1');
    expect(opened).toEqual({ stageId: '1-1', isOpen: true });

    const reopenedCleared = openStageGoalDialog('ch1-cert');
    expect(reopenedCleared).toEqual({ stageId: 'ch1-cert', isOpen: true });

    const normalized = openStageGoalDialog('2-5');
    expect(normalized).toEqual({ stageId: 'ch2-cert', isOpen: true });

    const closed = closeStageGoalDialog(opened);
    expect(closed).toEqual({ stageId: '1-1', isOpen: false });
    expect(closeStageGoalDialog(closed)).toBe(closed);
  });
});

describe('buildStageGoalDialogViewModel', () => {
  it('formats category badges (CH N, BONUS, CERT) and cleared badge + CTA label', () => {
    const normalVm = buildStageGoalDialogViewModel(STAGE_DEFINITIONS['1-1'], false);
    expect(normalVm).toEqual({
      stageId: '1-1',
      category: 'normal',
      categoryBadge: 'Stage 1-1 · CH 1',
      isCleared: false,
      clearedBadge: null,
      ctaLabel: '미션 시작하기 →',
      headline: STAGE_DEFINITIONS['1-1'].intro!.headline,
      oneLiner: STAGE_DEFINITIONS['1-1'].intro!.oneLiner,
      bullets: STAGE_DEFINITIONS['1-1'].intro!.bullets,
      goal: STAGE_DEFINITIONS['1-1'].intro!.goal,
    });

    const bonusVm = buildStageGoalDialogViewModel(STAGE_DEFINITIONS['b1'], false);
    expect(bonusVm.category).toBe('bonus');
    expect(bonusVm.categoryBadge).toBe('Stage b1 · BONUS');
    expect(bonusVm.clearedBadge).toBeNull();
    expect(bonusVm.ctaLabel).toBe('미션 시작하기 →');

    const certClearedVm = buildStageGoalDialogViewModel(STAGE_DEFINITIONS['ch1-cert'], true);
    expect(certClearedVm.category).toBe('cert');
    expect(certClearedVm.categoryBadge).toBe('Stage ch1-cert · CERT');
    expect(certClearedVm.isCleared).toBe(true);
    expect(certClearedVm.clearedBadge).toBe('CLEARED');
    expect(certClearedVm.ctaLabel).toBe('확인');
    expect(certClearedVm.headline).toBe(STAGE_DEFINITIONS['ch1-cert'].intro!.headline);
    expect(certClearedVm.goal).toBe(STAGE_DEFINITIONS['ch1-cert'].intro!.goal);
  });
});
