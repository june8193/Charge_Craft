import type { VerifyFeedbackScenario } from './verifyFeedbackModel';

const SCENARIO_STATUS_ICON: Record<VerifyFeedbackScenario['status'], string> = {
  passed: '✓',
  failed: '✕',
  pending: '○',
};

interface VerifyScenarioListProps {
  scenarios: readonly VerifyFeedbackScenario[];
  className: string;
  testIdPrefix: string;
}

/**
 * Renders Verification Scenario status rows shared by the inline card and clear modal.
 */
export function VerifyScenarioList({
  scenarios,
  className,
  testIdPrefix,
}: VerifyScenarioListProps) {
  return (
    <ul className={className}>
      {scenarios.map((scenario) => (
        <li
          key={scenario.id}
          className={`cc-verify-feedback-scenario is-${scenario.status}`}
          data-testid={`${testIdPrefix}-${scenario.id}`}
        >
          <span className="cc-verify-feedback-scenario-icon" aria-hidden="true">
            {SCENARIO_STATUS_ICON[scenario.status]}
          </span>
          <span className="cc-verify-feedback-scenario-name">{scenario.name}</span>
        </li>
      ))}
    </ul>
  );
}
