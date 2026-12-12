import { useCallback, useMemo, useRef, useState } from 'react';
import type { CompletionContext, CompletionResult } from '@codemirror/autocomplete';
import type { BuildDiagnostic } from '../../core/build/DiagnosticsParser';
import { CWorkspaceLanguageIntelligence } from '../../core/editor/CWorkspaceLanguageIntelligence';
import type { IndexableFileInput } from '../../core/editor/CSymbolIndexer';
import type { FindReferencesResult, SymbolReference } from '../../core/editor/FindReferences';
import type { NavigationLocation } from '../../core/editor/NavigationHistory';
import type { SymbolHoverInfo } from '../../core/editor/SymbolHover';

/**
 * Cohesive editor intelligence adapter passed to editor views (docked PaneWorkspace
 * and auxiliary pop-out windows) instead of individual pass-through callbacks.
 */
export interface EditorIntelligenceAdapter {
  readonly referencesPeek: FindReferencesResult | null;
  goToDefinition: (filePath: string, offset: number) => void;
  findReferences: (filePath: string, offset: number) => void;
  getHoverLinkRange: (filePath: string, offset: number) => { from: number; to: number } | null;
  getSymbolHoverInfo: (filePath: string, offset: number) => SymbolHoverInfo | null;
  getCompletions: (filePath: string, context: CompletionContext) => CompletionResult | null;
  selectReference: (ref: SymbolReference) => void;
  closeReferencesPeek: () => void;
  onCursorChange?: (filePath: string, line: number, column: number) => void;
}

export interface UseCWorkspaceIntelligenceOptions {
  playerFiles: readonly IndexableFileInput[];
  stageId?: string;
  includeDirs?: readonly string[];
  diagnostics?: readonly BuildDiagnostic[];
  getCurrentActiveLocation?: () => NavigationLocation | null;
  onNavigateToLocation: (target: NavigationLocation) => void;
  onCursorChange?: (filePath: string, line: number, column: number) => void;
}

export interface UseCWorkspaceIntelligenceResult {
  intelligence: EditorIntelligenceAdapter;
  navigateWithHistory: (
    target: NavigationLocation,
    originOverride?: NavigationLocation | null,
  ) => void;
  stepNavigationHistory: (direction: 'back' | 'forward') => void;
  resetNavigationState: () => void;
}

/**
 * React adapter over `CWorkspaceLanguageIntelligence` that manages References Peek
 * state and navigation callbacks for editor workspaces.
 */
export function useCWorkspaceIntelligence({
  playerFiles,
  stageId,
  includeDirs,
  diagnostics,
  getCurrentActiveLocation,
  onNavigateToLocation,
  onCursorChange,
}: UseCWorkspaceIntelligenceOptions): UseCWorkspaceIntelligenceResult {
  const intelRef = useRef<CWorkspaceLanguageIntelligence | null>(null);
  if (!intelRef.current) {
    intelRef.current = new CWorkspaceLanguageIntelligence({
      playerFiles,
      stageId,
      includeDirs,
      diagnostics,
    });
  } else {
    intelRef.current.updateWorkspace({
      playerFiles,
      stageId,
      includeDirs,
      diagnostics,
    });
  }

  const getCurrentActiveLocationRef = useRef(getCurrentActiveLocation);
  getCurrentActiveLocationRef.current = getCurrentActiveLocation;

  const onNavigateToLocationRef = useRef(onNavigateToLocation);
  onNavigateToLocationRef.current = onNavigateToLocation;

  const onCursorChangeRef = useRef(onCursorChange);
  onCursorChangeRef.current = onCursorChange;

  const [referencesPeek, setReferencesPeek] = useState<FindReferencesResult | null>(null);

  const navigateWithHistory = useCallback(
    (target: NavigationLocation, originOverride?: NavigationLocation | null) => {
      const origin =
        originOverride !== undefined
          ? originOverride
          : (getCurrentActiveLocationRef.current?.() ?? null);
      const normalized = intelRef.current!.navigateTo(target, origin);
      if (!normalized) {
        return;
      }
      setReferencesPeek(null);
      onNavigateToLocationRef.current(normalized);
    },
    [],
  );

  const stepNavigationHistory = useCallback((direction: 'back' | 'forward') => {
    const target =
      direction === 'back' ? intelRef.current!.goBack() : intelRef.current!.goForward();
    if (target) {
      setReferencesPeek(null);
      onNavigateToLocationRef.current(target);
    }
  }, []);

  const resetNavigationState = useCallback(() => {
    intelRef.current!.clearNavigationHistory();
    setReferencesPeek(null);
  }, []);

  const goToDefinition = useCallback((filePath: string, offset: number) => {
    const outcome = intelRef.current!.goToDefinition(filePath, offset);
    if (outcome.kind === 'references-peek') {
      setReferencesPeek(outcome.references);
      return;
    }
    if (outcome.kind === 'jumped') {
      setReferencesPeek(null);
      onNavigateToLocationRef.current(outcome.target);
    }
  }, []);

  const findReferences = useCallback((filePath: string, offset: number) => {
    const refs = intelRef.current!.findReferences(filePath, offset);
    if (refs) {
      setReferencesPeek(refs);
    }
  }, []);

  const getHoverLinkRange = useCallback(
    (filePath: string, offset: number) => intelRef.current!.getHoverLinkRange(filePath, offset),
    [],
  );

  const getSymbolHoverInfo = useCallback(
    (filePath: string, offset: number) => intelRef.current!.getSymbolHover(filePath, offset),
    [],
  );

  const getCompletions = useCallback(
    (filePath: string, context: CompletionContext) =>
      intelRef.current!.getCodeMirrorCompletions(filePath, context),
    [],
  );

  const selectReference = useCallback(
    (ref: SymbolReference) => {
      navigateWithHistory({
        file: ref.file,
        line: ref.line,
        column: ref.column,
      });
    },
    [navigateWithHistory],
  );

  const closeReferencesPeek = useCallback(() => {
    setReferencesPeek(null);
  }, []);

  const handleCursorChange = useCallback(
    (filePath: string, line: number, column: number) => {
      onCursorChangeRef.current?.(filePath, line, column);
    },
    [],
  );

  const intelligence = useMemo<EditorIntelligenceAdapter>(
    () => ({
      referencesPeek,
      goToDefinition,
      findReferences,
      getHoverLinkRange,
      getSymbolHoverInfo,
      getCompletions,
      selectReference,
      closeReferencesPeek,
      onCursorChange: handleCursorChange,
    }),
    [
      closeReferencesPeek,
      findReferences,
      getCompletions,
      getHoverLinkRange,
      getSymbolHoverInfo,
      goToDefinition,
      handleCursorChange,
      referencesPeek,
      selectReference,
    ],
  );

  return {
    intelligence,
    navigateWithHistory,
    stepNavigationHistory,
    resetNavigationState,
  };
}
