interface VerifyRegressionBannerProps {
  regressedStageIds: readonly string[];
  testIdPrefix: string;
  onNavigateToStage?: (stageId: string) => void;
  onOpenTechTree?: () => void;
}

/**
 * Displays a cumulative regression warning banner with quick-jump stage and Tech Tree actions.
 */
export function VerifyRegressionBanner({
  regressedStageIds,
  testIdPrefix,
  onNavigateToStage,
  onOpenTechTree,
}: VerifyRegressionBannerProps) {
  if (regressedStageIds.length === 0) {
    return null;
  }

  return (
    <div
      className="cc-verify-regression-banner"
      role="alert"
      data-testid={`${testIdPrefix}-regression-banner`}
    >
      <div className="cc-verify-regression-banner-title">
        ⚠ 누적 회귀 감지: 이전 스테이지 재검증이 필요합니다 ({regressedStageIds.join(', ')})
      </div>
      <div className="cc-verify-regression-banner-actions">
        {onNavigateToStage &&
          regressedStageIds.map((stageId) => (
            <button
              key={stageId}
              type="button"
              className="cc-verify-regression-stage-btn"
              data-testid={`${testIdPrefix}-regression-stage-${stageId}`}
              onClick={() => onNavigateToStage(stageId)}
            >
              {stageId} 이동 →
            </button>
          ))}
        {onOpenTechTree && (
          <button
            type="button"
            className="cc-verify-regression-tree-btn"
            data-testid={`${testIdPrefix}-regression-tech-tree-btn`}
            onClick={onOpenTechTree}
          >
            테크 트리에서 확인
          </button>
        )}
      </div>
    </div>
  );
}
