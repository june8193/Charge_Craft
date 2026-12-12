import type { BuildDiagnostic } from '../../core/build/DiagnosticsParser';
import {
  CurriculumRegistry,
  getStagePolicy,
  type TechTreeNodeState,
} from '../../core/curriculum/CurriculumRegistry';
import { normalizeStageId } from '../../core/curriculum/curriculumData';
import type { StageProgressEntry } from '../../core/persistence/WorkspacePersistence';
import type { VerificationResult } from '../../core/simulation/VerificationRunner';

export type VerifyFeedbackOutcome = 'pass' | 'fail' | 'build_error';

export interface VerifyFeedbackScenario {
  id: number;
  name: string;
  status: 'passed' | 'failed' | 'pending';
}

export interface VerifyFeedbackState {
  stageId: string;
  outcome: VerifyFeedbackOutcome;
  scenarios: VerifyFeedbackScenario[];
  buildErrorSummary?: string;
  isStale: boolean;
  isInlineDismissed: boolean;
  isModalOpen: boolean;
  regressedStageIds: string[];
}

export interface NextStageRecommendation {
  id: string;
  title: string;
}

/**
 * Counts passed and total Verification Scenarios in a feedback state.
 */
export function getScenarioPassCounts(
  scenarios: readonly VerifyFeedbackScenario[],
): { passed: number; total: number } {
  let passed = 0;
  for (const scenario of scenarios) {
    if (scenario.status === 'passed') {
      passed += 1;
    }
  }
  return { passed, total: scenarios.length };
}

const DEFAULT_BUILD_ERROR_SUMMARY = '빌드 오류가 발생했습니다.';

function extractBuildErrorSummary(diagnostics: readonly BuildDiagnostic[]): string {
  const primaryError = diagnostics.find((diag) => diag.severity === 'error') ?? diagnostics[0];
  const message = primaryError?.message?.trim();
  return message && message.length > 0 ? message : DEFAULT_BUILD_ERROR_SUMMARY;
}

function isBonusStageNode(node: TechTreeNodeState): boolean {
  return getStagePolicy(node.id).category === 'bonus';
}

/**
 * Creates a VerifyFeedbackState from a completed VerificationResult.
 */
export function applyVerificationResult(result: VerificationResult): VerifyFeedbackState {
  return {
    stageId: result.stageId,
    outcome: result.passed ? 'pass' : 'fail',
    scenarios: result.scenarios.map((scenario) => ({
      id: scenario.id,
      name: scenario.name,
      status: scenario.status,
    })),
    isStale: false,
    isInlineDismissed: false,
    isModalOpen: result.passed,
    regressedStageIds: [],
  };
}

/**
 * Creates a VerifyFeedbackState for a build failure during Verify.
 */
export function applyVerifyBuildError(
  stageId: string,
  diagnostics: readonly BuildDiagnostic[],
): VerifyFeedbackState {
  return {
    stageId,
    outcome: 'build_error',
    scenarios: [],
    buildErrorSummary: extractBuildErrorSummary(diagnostics),
    isStale: false,
    isInlineDismissed: false,
    isModalOpen: false,
    regressedStageIds: [],
  };
}

/**
 * Marks the current Verify feedback as stale when player code changes.
 */
export function markVerifyFeedbackStale(
  state: VerifyFeedbackState | null,
): VerifyFeedbackState | null {
  if (!state || state.isStale) {
    return state;
  }
  return {
    ...state,
    isStale: true,
  };
}

/**
 * Dismisses the Testbed inline result card without closing modal state.
 */
export function dismissVerifyFeedbackInline(
  state: VerifyFeedbackState | null,
): VerifyFeedbackState | null {
  if (!state || state.isInlineDismissed) {
    return state;
  }
  return {
    ...state,
    isInlineDismissed: true,
  };
}

/**
 * Closes the centered clear modal while keeping the inline result card intact.
 */
export function dismissVerifyFeedbackModal(
  state: VerifyFeedbackState | null,
): VerifyFeedbackState | null {
  if (!state || !state.isModalOpen) {
    return state;
  }
  return {
    ...state,
    isModalOpen: false,
  };
}

/**
 * Extracts stage IDs currently marked as needs_reverify from a progress map.
 */
export function extractRegressedStageIds(
  progress: Record<string, StageProgressEntry>,
  excludeStageId?: string,
): string[] {
  return Object.entries(progress)
    .filter(([id, entry]) => id !== excludeStageId && entry.status === 'needs_reverify')
    .map(([id]) => id);
}

/**
 * Merges background cumulative regression stage IDs into the active PASS feedback state.
 */
export function mergeVerifyRegressions(
  state: VerifyFeedbackState | null,
  stageId: string,
  regressedStageIds: readonly string[],
): VerifyFeedbackState | null {
  if (
    !state ||
    state.outcome !== 'pass' ||
    state.stageId !== stageId ||
    regressedStageIds.length === 0
  ) {
    return state;
  }
  const merged = Array.from(new Set([...state.regressedStageIds, ...regressedStageIds]));
  return {
    ...state,
    regressedStageIds: merged,
  };
}

/**
 * Recommends the next unlocked, uncleared main (non-bonus preferred) stage
 * from the curriculum dependency graph, or null when no next stage exists.
 */
export function recommendNextStage(
  currentStageId: string,
  stageProgress: Record<string, StageProgressEntry>,
  registry: CurriculumRegistry,
): NextStageRecommendation | null {
  const normalizedCurrent = normalizeStageId(currentStageId);
  if (normalizedCurrent === 'ch5-cert') {
    return null;
  }

  const tree = registry.getTechTree(stageProgress, normalizedCurrent);
  const allNodes = tree.chapters.flatMap((chapter) => chapter.nodes);
  const currentIndex = allNodes.findIndex((node) => node.id === normalizedCurrent);
  const activeCandidates = allNodes.filter(
    (node) => node.id !== normalizedCurrent && node.status === 'active',
  );

  if (activeCandidates.length === 0) {
    return null;
  }

  const mainCandidates = activeCandidates.filter((node) => !isBonusStageNode(node));
  const picked =
    mainCandidates.find((node) => node.requires.includes(normalizedCurrent)) ??
    mainCandidates.find((node) => {
      const idx = allNodes.indexOf(node);
      return currentIndex >= 0 && idx > currentIndex;
    }) ??
    mainCandidates[0] ??
    activeCandidates.find((node) => node.requires.includes(normalizedCurrent)) ??
    activeCandidates[0] ??
    null;

  if (!picked) {
    return null;
  }

  return {
    id: picked.id,
    title: picked.title,
  };
}
