import { describe, expect, it } from 'vitest';
import {
  DEFAULT_STAGE_ID,
  STAGE_DEFINITIONS,
  type StageIntroMeta,
} from '../../src/core/curriculum/curriculumData';
import {
  INITIAL_STAGE_GOAL_DIALOG_STATE,
  buildStageGoalDialogViewModel,
  closeStageGoalDialog,
  openStageGoalDialog,
} from '../../src/renderer/workbench/stageGoalDialogModel';

const EXPECTED_NON_TUTORIAL_STAGE_IDS = [
  '1-1',
  '1-2',
  '1-3',
  '1-4',
  '1-5',
  'ch1-cert',
  '2-1',
  '2-2',
  'b1',
  '2-3',
  '2-4',
  'ch2-cert',
  '3-1',
  'b2',
  '3-2',
  '3-3',
  'ch3-cert',
  '4-1',
  '4-2',
  'b4',
  'b3',
  '4-3',
  'ch4-cert',
  '5-1',
  '5-2',
  '5-3',
  'ch5-cert',
  '6-1',
  '6-2',
  '6-3',
  'ch6-cert',
  '7-1',
  'b5',
  '7-2',
  'ch7-cert',
  '8-1',
  '8-2',
  '8-3',
  'ch8-cert',
] as const;

describe('StageDefinition intro contract', () => {
  it('covers all 39 non-0-1 playable stages with non-empty headline, oneLiner, 3 bullets, and goal distinct from briefing summary', () => {
    const nonTutorialStageIds = Object.keys(STAGE_DEFINITIONS).filter((id) => id !== DEFAULT_STAGE_ID);
    expect(nonTutorialStageIds).toHaveLength(39);
    expect(new Set(nonTutorialStageIds)).toEqual(new Set(EXPECTED_NON_TUTORIAL_STAGE_IDS));
    expect(STAGE_DEFINITIONS[DEFAULT_STAGE_ID].intro).toBeUndefined();

    for (const stageId of EXPECTED_NON_TUTORIAL_STAGE_IDS) {
      const stage = STAGE_DEFINITIONS[stageId];
      expect(stage, `Missing stage definition for ${stageId}`).toBeDefined();
      const intro: StageIntroMeta | undefined = stage.intro;
      expect(intro, `Missing intro for ${stageId}`).toBeDefined();
      expect(intro!.headline.trim().length, `Empty headline for ${stageId}`).toBeGreaterThan(0);
      expect(intro!.oneLiner.trim().length, `Empty oneLiner for ${stageId}`).toBeGreaterThan(0);
      expect(intro!.bullets.length, `Expected 3 bullets for ${stageId}`).toBe(3);
      for (const [index, bullet] of intro!.bullets.entries()) {
        expect(bullet.trim().length, `Empty bullet[${index}] for ${stageId}`).toBeGreaterThan(0);
      }
      expect(intro!.goal.trim().length, `Empty goal for ${stageId}`).toBeGreaterThan(0);
      expect(intro!.oneLiner.trim(), `oneLiner duplicates briefing.summary for ${stageId}`).not.toBe(
        stage.briefing.summary.trim(),
      );
      expect(intro!.goal.trim(), `goal duplicates briefing.summary for ${stageId}`).not.toBe(
        stage.briefing.summary.trim(),
      );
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

  it('classifies all catalog bonus, cert, and normal stages without regex guessing on unknown IDs', () => {
    for (const bonusId of ['b1', 'b2', 'b3', 'b4'] as const) {
      const vm = buildStageGoalDialogViewModel(STAGE_DEFINITIONS[bonusId], false);
      expect(vm.category).toBe('bonus');
      expect(vm.categoryBadge).toBe(`Stage ${bonusId} · BONUS`);
    }

    for (const certId of ['ch1-cert', 'ch2-cert', 'ch3-cert', 'ch4-cert', 'ch5-cert'] as const) {
      const vm = buildStageGoalDialogViewModel(STAGE_DEFINITIONS[certId], false);
      expect(vm.category).toBe('cert');
      expect(vm.categoryBadge).toBe(`Stage ${certId} · CERT`);
    }

    const unknownBonusLikeVm = buildStageGoalDialogViewModel(
      { ...STAGE_DEFINITIONS['1-1'], id: 'b99', chapterId: 'ch1' },
      false,
    );
    expect(unknownBonusLikeVm.category).toBe('normal');
    expect(unknownBonusLikeVm.categoryBadge).toBe('Stage b99 · CH 1');
  });
});
