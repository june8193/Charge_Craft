import { useEffect, useRef } from 'react';
import type {
  VerifyFeedbackScenario,
  VerifyScenarioItemStatus,
} from '../../core/session/verifyFeedbackModel';

const SCENARIO_STATUS_ICON: Record<VerifyScenarioItemStatus, string> = {
  passed: '✓',
  failed: '✕',
  running: '▸',
  pending: '○',
};

interface VerifyScenarioListProps {
  scenarios: readonly VerifyFeedbackScenario[];
  className: string;
  testIdPrefix: string;
  showFailureSummary?: boolean;
}

/**
 * Renders Verification Scenario status rows shared by the inline card and clear modal.
 */
export function VerifyScenarioList({
  scenarios,
  className,
  testIdPrefix,
  showFailureSummary = false,
}: VerifyScenarioListProps) {
  const itemRefs = useRef<Map<number, HTMLLIElement>>(new Map());
  const activeScenario =
    scenarios.find((scenario) => scenario.status === 'running') ??
    scenarios.find((scenario) => scenario.status === 'failed');
  const activeScenarioId = activeScenario?.id ?? null;
  const activeScenarioStatus = activeScenario?.status ?? null;

  useEffect(() => {
    if (activeScenarioId === null) {
      return;
    }
    const targetEl = itemRefs.current.get(activeScenarioId);
    targetEl?.scrollIntoView?.({ block: 'nearest' });
  }, [activeScenarioId, activeScenarioStatus]);

  return (
    <ul className={className}>
      {scenarios.map((scenario) => (
        <li
          key={scenario.id}
          ref={(el) => {
            if (el) {
              itemRefs.current.set(scenario.id, el);
            } else {
              itemRefs.current.delete(scenario.id);
            }
          }}
          className={`cc-verify-feedback-scenario is-${scenario.status}`}
          data-testid={`${testIdPrefix}-${scenario.id}`}
        >
          <span className="cc-verify-feedback-scenario-icon" aria-hidden="true">
            {SCENARIO_STATUS_ICON[scenario.status]}
          </span>
          <div className="cc-verify-feedback-scenario-body">
            <span className="cc-verify-feedback-scenario-name">{scenario.name}</span>
            {showFailureSummary && scenario.status === 'failed' && scenario.failureSummary && (
              <div
                className="cc-verify-feedback-scenario-failure"
                data-testid={`${testIdPrefix}-${scenario.id}-failure`}
              >
                {scenario.failureSummary}
              </div>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
