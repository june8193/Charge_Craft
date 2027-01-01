import { isBuildStage4Active } from '../../core/build/BuildConfig';
import type { VerifyBuildProgressPhase } from '../../core/build/BuildEngine';
import type { BuildDiagnostic, BuildStage } from '../../core/build/DiagnosticsParser';
import {
  CurriculumRegistry,
  type TechTreeNodeState,
} from '../../core/curriculum/CurriculumRegistry';
import { normalizeStageId } from '../../core/curriculum/curriculumData';
import type { StageProgressEntry } from '../../core/persistence/SaveSchema';
import {
  getStageVerificationScenarios,
  type VerificationResult,
} from '../../core/simulation/VerificationRunner';

export type { VerifyBuildProgressPhase };
export type VerifyFeedbackPhase = 'building' | 'testing' | 'done';
export type VerifyFeedbackOutcome = 'in_progress' | 'pass' | 'fail' | 'build_error';
export type VerifyScenarioItemStatus = 'passed' | 'failed' | 'running' | 'pending';

export interface VerifyBuildStepState {
  status: 'pending' | 'running' | 'passed' | 'failed';
  hasMakefileStage: boolean;
  activePhase: VerifyBuildProgressPhase | null;
  failedStage?: BuildStage;
  elapsedMs?: number;
}

export interface VerifyFeedbackScenario {
  id: number;
  name: string;
  status: VerifyScenarioItemStatus;
  failureSummary?: string;
}

export interface VerifyFeedbackState {
  stageId: string;
  phase?: VerifyFeedbackPhase;
  outcome: VerifyFeedbackOutcome;
  scenarios: VerifyFeedbackScenario[];
  buildStep?: VerifyBuildStepState;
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

function extractPrimaryErrorDiagnostic(
  diagnostics: readonly BuildDiagnostic[],
): BuildDiagnostic | undefined {
  return diagnostics.find((diag) => diag.severity === 'error') ?? diagnostics[0];
}

function extractBuildErrorSummary(diagnostics: readonly BuildDiagnostic[]): string {
  const primaryError = extractPrimaryErrorDiagnostic(diagnostics);
  const message = primaryError?.message?.trim();
  return message && message.length > 0 ? message : DEFAULT_BUILD_ERROR_SUMMARY;
}

function toPendingScenarios(stageId: string): VerifyFeedbackScenario[] {
  return getStageVerificationScenarios(stageId).map((scenario) => ({
    id: scenario.id,
    name: scenario.name,
    status: 'pending',
  }));
}

function isBonusStageNode(node: TechTreeNodeState, registry: CurriculumRegistry): boolean {
  return registry.getStagePolicy(node.id).category === 'bonus';
}

export const VERIFY_CLEAR_MODAL_DELAY_MS = 350;

/**
 * Computes adaptive per-scenario step playback delay (80..200ms).
 */
export function computeVerifyScenarioStepDelayMs(totalScenarios: number): number {
  const safeCount = Math.max(1, totalScenarios);
  const raw = Math.round(1050 / safeCount);
  return Math.min(200, Math.max(80, raw));
}

/**
 * Creates the initial BUILDING feedback state immediately when Verify is clicked.
 */
export function createVerifyBuildingState(
  stageId: string,
  hasMakefileStage = isBuildStage4Active(normalizeStageId(stageId)),
): VerifyFeedbackState {
  return {
    stageId,
    phase: 'building',
    outcome: 'in_progress',
    scenarios: toPendingScenarios(stageId),
    buildStep: {
      status: 'running',
      hasMakefileStage,
      activePhase: hasMakefileStage ? 'makefile' : 'compile',
    },
    isStale: false,
    isInlineDismissed: false,
    isModalOpen: false,
    regressedStageIds: [],
  };
}

/**
 * Advances the active firmware build phase while in BUILDING phase.
 */
export function advanceVerifyBuildPhase(
  state: VerifyFeedbackState | null,
  phase: VerifyBuildProgressPhase,
): VerifyFeedbackState | null {
  if (!state || state.phase !== 'building' || !state.buildStep) {
    return state;
  }
  if (state.buildStep.activePhase === phase) {
    return state;
  }
  return {
    ...state,
    buildStep: {
      ...state.buildStep,
      activePhase: phase,
    },
  };
}

const BUILD_FAILED_STAGE_LABELS: Partial<Record<BuildStage, string>> = {
  makefile: 'Makefile 규칙 실패',
  preprocess: 'clang 컴파일 실패',
  compile: 'clang 컴파일 실패',
  link: 'ld.lld 링크 실패',
};

/**
 * Formats the single-line firmware build status label on the right side of the build row.
 */
export function formatVerifyBuildStepLabel(buildStep: VerifyBuildStepState): string {
  if (buildStep.status === 'pending') {
    return '대기';
  }
  if (buildStep.status === 'passed') {
    return buildStep.elapsedMs !== undefined
      ? `완료 (${Math.round(buildStep.elapsedMs)} ms)`
      : '완료';
  }
  if (buildStep.status === 'failed') {
    return (
      (buildStep.failedStage && BUILD_FAILED_STAGE_LABELS[buildStep.failedStage]) ??
      '빌드 실패'
    );
  }
  if (buildStep.hasMakefileStage) {
    switch (buildStep.activePhase) {
      case 'makefile':
        return '1/3 Makefile 확인…';
      case 'compile':
        return '2/3 컴파일 (.c → .o)…';
      case 'link':
        return '3/3 링크 (ld.lld)…';
      default:
        return '빌드 준비…';
    }
  }
  return buildStep.activePhase === 'link'
    ? '2/2 링크 (ld.lld)…'
    : '1/2 컴파일 (.c → .o)…';
}

const VERIFY_BUTTON_BUILD_LABELS: Record<VerifyBuildProgressPhase, string> = {
  makefile: 'Checking Makefile…',
  compile: 'Compiling…',
  link: 'Linking ELF…',
};

/**
 * Formats the Verify action button label based on active build/test progress.
 */
export function formatVerifyButtonLabel(
  isVerifying: boolean,
  feedback?: VerifyFeedbackState | null,
): string {
  if (!isVerifying) {
    return 'Verify';
  }
  if (feedback?.phase === 'building' && feedback.buildStep?.activePhase) {
    return VERIFY_BUTTON_BUILD_LABELS[feedback.buildStep.activePhase] ?? 'Verifying…';
  }
  return 'Verifying…';
}

/**
 * Transitions from BUILDING to TESTING after build succeeds, marking the first active scenario running.
 */
export function startVerifyScenarioTesting(
  state: VerifyFeedbackState | null,
  targetScenarios: readonly VerifyFeedbackScenario[],
  buildElapsedMs?: number,
): VerifyFeedbackState | null {
  if (!state) {
    return null;
  }
  const baseBuildStep = state.buildStep ?? {
    status: 'running' as const,
    hasMakefileStage: isBuildStage4Active(normalizeStageId(state.stageId)),
    activePhase: null,
  };
  return {
    ...state,
    phase: 'testing',
    outcome: 'in_progress',
    buildStep: {
      ...baseBuildStep,
      status: 'passed',
      activePhase: null,
      elapsedMs: buildElapsedMs,
    },
    scenarios: targetScenarios.map((scenario, idx) => ({
      id: scenario.id,
      name: scenario.name,
      status: idx === 0 && scenario.status !== 'pending' ? 'running' : 'pending',
    })),
  };
}

/**
 * Advances sequential scenario playback: reveals scenarios [0..activeIndex-1] and marks activeIndex running.
 */
export function advanceVerifyScenarioPlayback(
  state: VerifyFeedbackState | null,
  activeIndex: number,
  targetScenarios: readonly VerifyFeedbackScenario[],
): VerifyFeedbackState | null {
  if (!state || state.phase !== 'testing') {
    return state;
  }
  return {
    ...state,
    scenarios: targetScenarios.map((scenario, idx) => {
      if (idx < activeIndex) {
        return {
          id: scenario.id,
          name: scenario.name,
          status: scenario.status,
          ...(scenario.failureSummary ? { failureSummary: scenario.failureSummary } : {}),
        };
      }
      if (idx === activeIndex && scenario.status !== 'pending') {
        return {
          id: scenario.id,
          name: scenario.name,
          status: 'running',
        };
      }
      return {
        id: scenario.id,
        name: scenario.name,
        status: 'pending',
      };
    }),
  };
}

/**
 * Opens the VerifyClearModal for a completed PASS feedback state.
 */
export function openVerifyFeedbackModal(
  state: VerifyFeedbackState | null,
): VerifyFeedbackState | null {
  if (!state || state.outcome !== 'pass' || state.isModalOpen) {
    return state;
  }
  return {
    ...state,
    isModalOpen: true,
  };
}

export interface ApplyVerificationResultOptions {
  openModal?: boolean;
  buildStep?: VerifyBuildStepState;
}

/**
 * Creates a VerifyFeedbackState from a completed VerificationResult.
 */
export function applyVerificationResult(
  result: VerificationResult,
  options?: ApplyVerificationResultOptions,
): VerifyFeedbackState {
  return {
    stageId: result.stageId,
    phase: 'done',
    outcome: result.passed ? 'pass' : 'fail',
    scenarios: result.scenarios.map((scenario) => ({
      id: scenario.id,
      name: scenario.name,
      status: scenario.status,
      ...(scenario.failureSummary ? { failureSummary: scenario.failureSummary } : {}),
    })),
    ...(options?.buildStep ? { buildStep: options.buildStep } : {}),
    isStale: false,
    isInlineDismissed: false,
    isModalOpen: options?.openModal ?? result.passed,
    regressedStageIds: [],
  };
}

export interface ApplyVerifyBuildErrorOptions {
  hasMakefileStage?: boolean;
  scenarios?: readonly VerifyFeedbackScenario[];
  failedStage?: BuildStage;
}

/**
 * Creates a VerifyFeedbackState for a build failure during Verify, preserving pending scenarios.
 */
export function applyVerifyBuildError(
  stageId: string,
  diagnostics: readonly BuildDiagnostic[],
  options?: ApplyVerifyBuildErrorOptions,
): VerifyFeedbackState {
  const primaryError = extractPrimaryErrorDiagnostic(diagnostics);
  const hasMakefileStage =
    options?.hasMakefileStage ?? isBuildStage4Active(normalizeStageId(stageId));
  return {
    stageId,
    phase: 'done',
    outcome: 'build_error',
    scenarios: options?.scenarios ? [...options.scenarios] : toPendingScenarios(stageId),
    buildStep: {
      status: 'failed',
      hasMakefileStage,
      activePhase: null,
      failedStage: options?.failedStage ?? primaryError?.stage ?? 'compile',
    },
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
  if (registry.getStagePolicy(normalizedCurrent).isTerminal) {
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

  const mainCandidates = activeCandidates.filter((node) => !isBonusStageNode(node, registry));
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
