import { useEffect, useRef } from 'react';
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
  const isOpen = feedback !== null && feedback.outcome === 'pass' && feedback.isModalOpen;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  if (!isOpen) {
    return null;
  }

  const { passed: passedCount, total: totalCount } = getScenarioPassCounts(feedback.scenarios);

  return (
    <div
      className="cc-verify-clear-modal-backdrop"
      data-testid="verify-clear-modal-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onCloseRef.current();
        }
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          onCloseRef.current();
        }
      }}
    >
      <div
        className="cc-verify-clear-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`${stageTitle} 클리어`}
        data-testid="verify-clear-modal"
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

        <h2 className="cc-verify-clear-modal-title">{stageTitle}</h2>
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
            type="button"
            className={`cc-sandbox-btn ${recommendedNextStage ? '' : 'is-primary'}`}
            data-testid="verify-clear-modal-tech-tree-btn"
            onClick={onOpenTechTree}
          >
            테크 트리 보기
          </button>
          {recommendedNextStage && (
            <button
              type="button"
              className="cc-sandbox-btn is-primary"
              data-testid="verify-clear-modal-next-stage-btn"
              onClick={() => onNavigateToStage(recommendedNextStage.id)}
            >
              다음 스테이지로 이동 →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
