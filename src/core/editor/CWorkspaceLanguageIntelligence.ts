import type { CompletionContext, CompletionResult } from '@codemirror/autocomplete';
import type { BuildDiagnostic } from '../build/DiagnosticsParser';
import {
  getPublicSystemHeadersForStage,
  isPublicSystemHeaderPath,
  resolveEditorFile,
  type ResolvedEditorFile,
} from '../starter/systemOverlay';
import {
  buildLineStarts,
  offsetToLineColumn,
  WorkspaceSymbolIndexer,
  type IndexableFileInput,
  type WorkspaceSymbolIndex,
} from './CSymbolIndexer';
import {
  findReferencesAt,
  findReferencesForSymbol,
  type FindReferencesResult,
} from './FindReferences';
import {
  resolveDefinitionAt,
  resolveHoverLinkRange,
  type GoToDefinitionOptions,
  type TextRange,
} from './GoToDefinition';
import {
  computeDiagnosticSpans,
  type DiagnosticSpan,
} from './InlineDiagnostics';
import {
  canGoBack as canGoBackState,
  canGoForward as canGoForwardState,
  createNavigationHistory,
  goBack as stepNavigationBack,
  goForward as stepNavigationForward,
  recordNavigationJump,
  type NavigationHistoryState,
  type NavigationLocation,
} from './NavigationHistory';
import {
  resolveSymbolHoverInfo,
  type SymbolHoverInfo,
} from './SymbolHover';
import {
  resolveCodeMirrorWorkspaceCompletions,
  resolveWorkspaceCompletions,
  type WorkspaceCompletionContext,
} from './WorkspaceAutocomplete';

export interface CWorkspaceIntelligenceOptions {
  playerFiles?: readonly IndexableFileInput[];
  stageId?: string;
  publicSystemHeaders?: Record<string, string>;
  includeDirs?: readonly string[];
  diagnostics?: readonly BuildDiagnostic[];
  maxHistoryEntries?: number;
}

export type CGoToDefinitionOutcome =
  | {
      kind: 'jumped';
      origin: NavigationLocation;
      target: NavigationLocation;
    }
  | {
      kind: 'references-peek';
      origin: NavigationLocation;
      symbolName: string;
      references: FindReferencesResult;
    }
  | {
      kind: 'not-found';
    };

function filterPublicSystemHeaders(
  headers: Record<string, string>,
): Record<string, string> {
  const filtered: Record<string, string> = {};
  for (const [path, content] of Object.entries(headers)) {
    if (isPublicSystemHeaderPath(path)) {
      filtered[path] = content;
    }
  }
  return filtered;
}

function filterPlayerFiles(
  files: readonly IndexableFileInput[],
): readonly IndexableFileInput[] {
  return files.filter((f) => !f.path.startsWith('system/'));
}

/**
 * Deep Module encapsulating C workspace language intelligence:
 * incremental symbol indexing cache, public system header filtering,
 * definition/references/hover/completion/diagnostic queries, and navigation history.
 */
export class CWorkspaceLanguageIntelligence {
  private playerFiles: readonly IndexableFileInput[] = [];
  private rawPlayerFilesRef: readonly IndexableFileInput[] | undefined;
  private stageId: string | undefined;
  private publicSystemHeaders: Record<string, string> = {};
  private rawPublicHeadersRef: Record<string, string> | undefined;
  private includeDirs: readonly string[] = [];
  private diagnostics: readonly BuildDiagnostic[] = [];

  private readonly symbolIndexer = new WorkspaceSymbolIndexer();
  private cachedIndex: WorkspaceSymbolIndex | null = null;
  private cachedIndexPlayerFiles: readonly IndexableFileInput[] | null = null;
  private cachedIndexPublicHeaders: Record<string, string> | null = null;
  private readonly maxHistoryEntries: number | undefined;
  private navigationHistory: NavigationHistoryState;

  constructor(options: CWorkspaceIntelligenceOptions = {}) {
    this.maxHistoryEntries = options.maxHistoryEntries;
    this.navigationHistory = createNavigationHistory(options.maxHistoryEntries);
    this.updateWorkspace(options);
  }

  /** Updates workspace inputs, invalidating only affected internal caches. */
  updateWorkspace(next: Partial<CWorkspaceIntelligenceOptions>): void {
    if (next.playerFiles !== undefined && next.playerFiles !== this.rawPlayerFilesRef) {
      this.rawPlayerFilesRef = next.playerFiles;
      this.playerFiles = filterPlayerFiles(next.playerFiles);
    }

    if (next.publicSystemHeaders !== undefined) {
      if (next.publicSystemHeaders !== this.rawPublicHeadersRef) {
        this.rawPublicHeadersRef = next.publicSystemHeaders;
        this.publicSystemHeaders = filterPublicSystemHeaders(next.publicSystemHeaders);
      }
      if (next.stageId !== undefined) {
        this.stageId = next.stageId;
      }
    } else if (next.stageId !== undefined && next.stageId !== this.stageId) {
      this.stageId = next.stageId;
      this.rawPublicHeadersRef = undefined;
      this.publicSystemHeaders = getPublicSystemHeadersForStage(next.stageId);
    }

    if (next.includeDirs !== undefined) {
      this.includeDirs = next.includeDirs;
    }

    if (next.diagnostics !== undefined) {
      this.diagnostics = next.diagnostics;
    }
  }

  /** Resolves a player file or public system header, blocking private `system/` files. */
  resolveFile(filePath: string): ResolvedEditorFile {
    if (filePath.startsWith('system/') && !isPublicSystemHeaderPath(filePath)) {
      return { content: null, isPublicSystemHeader: false };
    }
    return resolveEditorFile(filePath, this.playerFiles, this.publicSystemHeaders);
  }

  /**
   * Resolves Go to Definition at `offset` in `filePath`:
   * computes `{ file, line, column }` origin & target, toggles `.c` <-> `.h`,
   * and falls back to `references-peek` when on a single definition with no declaration.
   */
  goToDefinition(filePath: string, offset: number): CGoToDefinitionOutcome {
    const resolved = this.resolveFile(filePath);
    if (resolved.content === null) {
      return { kind: 'not-found' };
    }

    const index = this.getSymbolIndex();
    const result = resolveDefinitionAt(
      filePath,
      resolved.content,
      offset,
      index,
      this.getGoToDefinitionOptions(),
    );
    const originPos = offsetToLineColumn(buildLineStarts(resolved.content), offset);
    const origin: NavigationLocation = {
      file: filePath,
      line: originPos.line,
      column: originPos.column,
    };

    if (result.kind === 'no-toggle-available') {
      const references = findReferencesForSymbol(result.symbolName, {
        index,
        playerFiles: this.playerFiles,
        publicSystemHeaders: this.publicSystemHeaders,
      });
      if (references) {
        return {
          kind: 'references-peek',
          origin,
          symbolName: result.symbolName,
          references,
        };
      }
      return { kind: 'not-found' };
    }

    if (result.kind !== 'jumped') {
      return { kind: 'not-found' };
    }

    this.navigationHistory = recordNavigationJump(
      this.navigationHistory,
      origin,
      result.target,
    );

    return {
      kind: 'jumped',
      origin,
      target: result.target,
    };
  }

  /**
   * Validates `target` exists in the workspace/public headers, records a navigation
   * jump from `origin` (if provided), and returns the normalized target location.
   */
  navigateTo(
    target: NavigationLocation,
    origin: NavigationLocation | null = null,
  ): NavigationLocation | null {
    if (this.resolveFile(target.file).content === null) {
      return null;
    }
    const normalized: NavigationLocation = {
      file: target.file,
      line: Math.max(1, target.line),
      column: Math.max(1, target.column),
    };
    this.navigationHistory = recordNavigationJump(
      this.navigationHistory,
      origin,
      normalized,
    );
    return normalized;
  }

  canGoBack(): boolean {
    return canGoBackState(this.navigationHistory);
  }

  canGoForward(): boolean {
    return canGoForwardState(this.navigationHistory);
  }

  goBack(): NavigationLocation | null {
    const step = stepNavigationBack(this.navigationHistory);
    this.navigationHistory = step.state;
    return step.location;
  }

  goForward(): NavigationLocation | null {
    const step = stepNavigationForward(this.navigationHistory);
    this.navigationHistory = step.state;
    return step.location;
  }

  clearNavigationHistory(): void {
    this.navigationHistory = createNavigationHistory(this.maxHistoryEntries);
  }

  /** Finds all workspace references for the symbol at `offset` in `filePath`. */
  findReferences(filePath: string, offset: number): FindReferencesResult | null {
    const resolved = this.resolveFile(filePath);
    if (resolved.content === null) {
      return null;
    }
    return findReferencesAt(resolved.content, offset, {
      index: this.getSymbolIndex(),
      playerFiles: this.playerFiles,
      publicSystemHeaders: this.publicSystemHeaders,
    });
  }

  /** Resolves hover signature, kind badge, location, and doc comment at `offset`. */
  getSymbolHover(filePath: string, offset: number): SymbolHoverInfo | null {
    const resolved = this.resolveFile(filePath);
    if (resolved.content === null) {
      return null;
    }
    return resolveSymbolHoverInfo(filePath, resolved.content, offset, this.getSymbolIndex());
  }

  /** Returns the `Ctrl`/hover link range at `offset`, or `null` if not navigable. */
  getHoverLinkRange(filePath: string, offset: number): TextRange | null {
    const resolved = this.resolveFile(filePath);
    if (resolved.content === null) {
      return null;
    }
    return resolveHoverLinkRange(
      filePath,
      resolved.content,
      offset,
      this.getSymbolIndex(),
      this.getGoToDefinitionOptions(),
    );
  }

  /** Resolves workspace C symbol and `#include` completions for `filePath`. */
  getCompletions(
    filePath: string,
    context: WorkspaceCompletionContext,
  ): CompletionResult | null {
    return resolveWorkspaceCompletions(filePath, context, {
      index: this.getSymbolIndex(),
      ...this.getGoToDefinitionOptions(),
    });
  }

  /** CodeMirror `CompletionContext` adapter for `getCompletions`. */
  getCodeMirrorCompletions(
    filePath: string,
    context: CompletionContext,
  ): CompletionResult | null {
    return resolveCodeMirrorWorkspaceCompletions(filePath, context, {
      index: this.getSymbolIndex(),
      ...this.getGoToDefinitionOptions(),
    });
  }

  /** Computes 0-based `[from, to)` inline diagnostic spans for `filePath`. */
  getDiagnosticSpans(filePath: string): DiagnosticSpan[] {
    const resolved = this.resolveFile(filePath);
    if (resolved.content === null) {
      return [];
    }
    return computeDiagnosticSpans(resolved.content, filePath, this.diagnostics);
  }

  protected getGoToDefinitionOptions(): GoToDefinitionOptions {
    return {
      includeDirs: this.includeDirs,
      playerFilePaths: this.playerFiles.map((f) => f.path),
      publicSystemHeaders: this.publicSystemHeaders,
    };
  }

  protected getSymbolIndex(): WorkspaceSymbolIndex {
    if (
      this.cachedIndex &&
      this.cachedIndexPlayerFiles === this.playerFiles &&
      this.cachedIndexPublicHeaders === this.publicSystemHeaders
    ) {
      return this.cachedIndex;
    }
    const index = this.symbolIndexer.indexWorkspace(
      this.playerFiles,
      this.publicSystemHeaders,
    );
    this.cachedIndex = index;
    this.cachedIndexPlayerFiles = this.playerFiles;
    this.cachedIndexPublicHeaders = this.publicSystemHeaders;
    return index;
  }
}
