import { debugPathsMatch } from '../build/ElfParser';
import type {
  CurriculumRegistry,
  ManualSection,
  ResolvedConceptEntry,
} from '../curriculum/CurriculumRegistry';
import type { EditorDocTab } from '../persistence/DockedWorkbenchLayout';
import type {
  SimulationSnapshot,
  SourceBreakpoint,
} from '../simulation/SimulationSession';
import {
  getPublicSystemHeadersForStage,
  resolveEditorFile,
} from '../starter/systemOverlay';

export interface EditorFileViewStateInput {
  filePath: string;
  stageId: string;
  playerFiles: readonly { path: string; content: string }[];
  dirtyPaths: ReadonlySet<string> | readonly string[];
  breakpoints: readonly SourceBreakpoint[];
  displayedSnapshot: SimulationSnapshot;
  publicSystemHeaders?: Record<string, string>;
}

export interface ResolvedEditorFileViewState {
  readonly content: string | null;
  readonly isPublicSystemHeader: boolean;
  readonly isDirty: boolean;
  readonly breakpoints: readonly number[];
  readonly executionLine: number | null;
}

export const EMPTY_EDITOR_FILE_VIEW_STATE: ResolvedEditorFileViewState = Object.freeze({
  content: null,
  isPublicSystemHeader: false,
  isDirty: false,
  breakpoints: Object.freeze([]),
  executionLine: null,
});

/**
 * Resolves editor file content, read-only public system header status, dirty state,
 * filtered breakpoints, and active execution line identically for both the main
 * docked editor and popped-out auxiliary windows (ADR-0008).
 */
export function resolveEditorFileViewState(
  input: EditorFileViewStateInput,
): ResolvedEditorFileViewState {
  const publicSystemHeaders =
    input.publicSystemHeaders ?? getPublicSystemHeadersForStage(input.stageId);
  const resolvedFile = resolveEditorFile(
    input.filePath,
    input.playerFiles,
    publicSystemHeaders,
  );
  const isDirty =
    !resolvedFile.isPublicSystemHeader &&
    (Array.isArray(input.dirtyPaths)
      ? input.dirtyPaths.includes(input.filePath)
      : (input.dirtyPaths as ReadonlySet<string>).has(input.filePath));
  const breakpoints = input.breakpoints
    .filter((bp) => bp.file === input.filePath)
    .map((bp) => bp.line);
  const executionLine =
    (input.displayedSnapshot.status === 'paused' ||
      input.displayedSnapshot.status === 'fault') &&
    input.displayedSnapshot.location &&
    debugPathsMatch(input.displayedSnapshot.location.file, input.filePath)
      ? input.displayedSnapshot.location.line
      : null;

  return {
    content: resolvedFile.content,
    isPublicSystemHeader: resolvedFile.isPublicSystemHeader,
    isDirty,
    breakpoints,
    executionLine,
  };
}

export type ResolvedDocTabViewState =
  | {
      kind: 'concepts';
      title: string;
      concept: ResolvedConceptEntry | undefined;
      relatedSection: ManualSection | undefined;
    }
  | {
      kind: 'manual';
      title: string;
      section: ManualSection | undefined;
      relatedSection: ManualSection | undefined;
    };

/**
 * Resolves documentation tab title, body entry, and related manual section
 * identically for both the main docked editor and popped-out auxiliary windows.
 */
export function resolveDocTabViewState(
  registry: CurriculumRegistry,
  target: { tab: EditorDocTab; sectionId: string },
  stageId?: string,
): ResolvedDocTabViewState {
  if (target.tab === 'concepts') {
    const concept = registry.getConceptEntry(target.sectionId, stageId);
    const relatedSection = concept?.relatedManualSectionId
      ? registry.resolveManualSection(concept.relatedManualSectionId, stageId)
      : undefined;
    return {
      kind: 'concepts',
      title: concept?.title ?? target.sectionId,
      concept,
      relatedSection,
    };
  }

  const section = registry.getManualSection(target.sectionId, stageId);
  const relatedSection = section?.relatedSectionId
    ? registry.resolveManualSection(section.relatedSectionId, stageId)
    : undefined;
  return {
    kind: 'manual',
    title: section?.title ?? target.sectionId,
    section,
    relatedSection,
  };
}
