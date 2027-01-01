import { useId } from 'react';
import { autofocusAttrRef, ModalDialog } from './ModalDialog';
import { VerifyRegressionBanner } from './VerifyRegressionBanner';
import { VerifyScenarioList } from './VerifyScenarioList';
import {
  getScenarioPassCounts,
  type NextStageRecommendation,
  type VerifyFeedbackState,
} from '../../core/session/verifyFeedbackModel';

interface VerifyClearModalProps {
  feedback: VerifyFeedbackState | null;
  stageTitle: string;
  recommendedNextStage: NextStageRecommendation | null;
  onClose: () => void;
  onNavigateToStage: (stageId: string) => void;
  onOpenTechTree: () => void;
}

/**
 * Centered clear modal displayed whenever Verify completes with PASS.
 */
export function VerifyClearModal({
  feedback,
  stageTitle,
  recommendedNextStage,
  onClose,
  onNavigateToStage,
  onOpenTechTree,
}: VerifyClearModalProps) {
  const titleId = useId();
  const isOpen = feedback !== null && feedback.outcome === 'pass' && feedback.isModalOpen;

  if (!isOpen) {
    return null;
  }

  const { passed: passedCount, total: totalCount } = getScenarioPassCounts(feedback.scenarios);

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={onClose}
      closedBy="any"
      ariaLabelledBy={titleId}
      className="cc-verify-clear-modal"
      dataTestId="verify-clear-modal"
    >
      <div className="cc-verify-clear-modal-header">
        <div className="cc-verify-clear-modal-badges">
          <span className="cc-verify-feedback-badge is-pass">PASS</span>
          <span className="cc-verify-feedback-count">
            {passedCount}/{totalCount} 통과
          </span>
        </div>
        <button
          type="button"
          className="cc-verify-feedback-dismiss-btn"
          data-testid="verify-clear-modal-close-btn"
          aria-label="클리어 모달 닫기"
          title="닫기"
          onClick={onClose}
        >
          ×
        </button>
      </div>

      <h1 id={titleId} className="cc-verify-clear-modal-title">
        {stageTitle}
      </h1>
      <p className="cc-verify-clear-modal-subtitle">
        모든 Verification Scenario를 통과했습니다.
      </p>

      <VerifyScenarioList
        scenarios={feedback.scenarios}
        className="cc-verify-clear-modal-scenarios"
        testIdPrefix="verify-clear-modal-scenario"
      />

      <VerifyRegressionBanner
        regressedStageIds={feedback.regressedStageIds}
        testIdPrefix="verify-clear-modal"
        onNavigateToStage={onNavigateToStage}
        onOpenTechTree={onOpenTechTree}
      />

      <div className="cc-verify-clear-modal-next-box">
        {recommendedNextStage ? (
          <>
            <span className="cc-verify-clear-modal-next-label">다음 진행 스테이지</span>
            <strong className="cc-verify-clear-modal-next-title">
              {recommendedNextStage.title}
            </strong>
          </>
        ) : (
          <>
            <span className="cc-verify-clear-modal-next-label">여정 완료</span>
            <strong className="cc-verify-clear-modal-next-title">
              테크 트리에서 전체 진행도와 인증 상태를 확인하세요.
            </strong>
          </>
        )}
      </div>

      <div className="cc-verify-clear-modal-actions">
        <button
          type="button"
          className="cc-sandbox-btn"
          data-testid="verify-clear-modal-keep-coding-btn"
          onClick={onClose}
        >
          계속 코드 보기
        </button>
        <button
          ref={!recommendedNextStage ? autofocusAttrRef : undefined}
          type="button"
          className={`cc-sandbox-btn ${recommendedNextStage ? '' : 'is-primary'}`}
          data-testid="verify-clear-modal-tech-tree-btn"
          onClick={onOpenTechTree}
          autoFocus={!recommendedNextStage}
        >
          테크 트리 보기
        </button>
        {recommendedNextStage && (
          <button
            ref={autofocusAttrRef}
            type="button"
            className="cc-sandbox-btn is-primary"
            data-testid="verify-clear-modal-next-stage-btn"
            onClick={() => onNavigateToStage(recommendedNextStage.id)}
            autoFocus
          >
            다음 스테이지로 이동 →
          </button>
        )}
      </div>
    </ModalDialog>
  );
}
