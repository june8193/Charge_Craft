import { useId } from 'react';
import { DEFAULT_STAGE_ID, type StageDefinition } from '../../core/curriculum/curriculumData';
import { autofocusAttrRef, ModalDialog } from './ModalDialog';
import { buildStageGoalDialogViewModel } from './stageGoalDialogModel';

interface StageGoalDialogProps {
  isOpen: boolean;
  stage: StageDefinition | null;
  isCleared: boolean;
  onClose: () => void;
}

/**
 * Centered stage goal intro modal shown when entering stages 1-1 through ch8-cert.
 */
export function StageGoalDialog({
  isOpen,
  stage,
  isCleared,
  onClose,
}: StageGoalDialogProps) {
  const titleId = useId();
  const shouldRender = isOpen && stage !== null && stage.id !== DEFAULT_STAGE_ID;

  if (!shouldRender || stage === null) {
    return null;
  }

  const vm = buildStageGoalDialogViewModel(stage, isCleared);

  return (
    <ModalDialog
      isOpen={shouldRender}
      onClose={onClose}
      closedBy="any"
      ariaLabelledBy={titleId}
      className="cc-stage-goal-dialog"
      dataTestId="stage-goal-dialog"
    >
      <div className="cc-stage-goal-dialog-header">
        <div className="cc-stage-goal-dialog-badges">
          <span className={`cc-stage-goal-dialog-badge is-${vm.category}`}>
            {vm.categoryBadge}
          </span>
          {vm.clearedBadge && (
            <span
              className="cc-stage-goal-dialog-cleared-badge"
              data-testid="stage-goal-dialog-cleared-badge"
            >
              {vm.clearedBadge}
            </span>
          )}
        </div>
        <button
          type="button"
          className="cc-verify-feedback-dismiss-btn"
          data-testid="stage-goal-dialog-close-btn"
          aria-label="스테이지 목표 닫기"
          title="닫기"
          onClick={onClose}
        >
          ×
        </button>
      </div>

      <h1 id={titleId} className="cc-stage-goal-dialog-title">
        {vm.headline}
      </h1>
      <p className="cc-stage-goal-dialog-oneliner">{vm.oneLiner}</p>

      <ul className="cc-stage-goal-dialog-bullets">
        {vm.bullets.map((bullet, index) => (
          <li key={index}>{bullet}</li>
        ))}
      </ul>

      <div className="cc-stage-goal-dialog-goal-box">
        <span className="cc-stage-goal-dialog-goal-label">GOAL</span>
        <p className="cc-stage-goal-dialog-goal-text">{vm.goal}</p>
      </div>

      <div className="cc-stage-goal-dialog-actions">
        <button
          ref={autofocusAttrRef}
          type="button"
          className="cc-sandbox-btn is-primary"
          data-testid="stage-goal-dialog-cta-btn"
          onClick={onClose}
          autoFocus
        >
          {vm.ctaLabel}
        </button>
      </div>
    </ModalDialog>
  );
}
