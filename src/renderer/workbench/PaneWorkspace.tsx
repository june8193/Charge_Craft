import { useEffect, useMemo, useRef, useState, type DragEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { debugPathsMatch } from '../../core/build/ElfParser';
import {
  closeEditorTab,
  moveEditorTabToPane,
  reorderEditorTab,
  selectEditorTab,
  setActiveEditorPane,
  setEditorSplitRatio,
  splitEditorPane,
  splitEditorPaneByDrop,
  type DockedWorkbenchLayout,
  type EditorPaneId,
  type EditorPaneState,
  type EditorSplitDirection,
  type EditorTabKind,
} from '../../core/persistence/DockedWorkbenchLayout';
import type { CurriculumRegistry } from '../../core/curriculum/CurriculumRegistry';
import type { PlayerFileRecord } from '../../core/vfs/WorkspaceVfs';
import {
  getPublicSystemHeadersForStage,
  isPublicSystemHeaderPath,
  resolveEditorFile,
} from '../../core/starter/systemOverlay';
import type { SimulationSnapshot, SimulationStatus } from '../../core/simulation/SimulationSession';
import type { CompletionContext, CompletionResult } from '@codemirror/autocomplete';
import { CodeMirrorEditor, type EditorJumpLocation } from './CodeMirrorEditor';
import { isMarkdownFilePath, MarkdownFileEditor } from './MarkdownFileEditor';
import type { BuildDiagnostic } from '../../core/build/DiagnosticsParser';
import type { SymbolHoverInfo } from '../../core/editor/SymbolHover';
import type { FindReferencesResult, SymbolReference } from '../../core/editor/FindReferences';
import { ReferencesPeekOverlay } from './ReferencesPeekOverlay';
import { ConceptDetailView, SectionDetailView } from './FloatingDatasheet';
import { getViewportSize } from './viewport';
import { EditorTabIcon, WorkbenchIcon } from './WorkbenchIcons';

const DEFAULT_EDITOR_SPLIT_RATIO = 0.5;
const SPLIT_EDGE_THRESHOLD = 0.28;
const POPOUT_EDGE_THRESHOLD = 16;

function isPointOutsideViewport(
  clientX: number,
  clientY: number,
  viewport = getViewportSize(),
): boolean {
  return clientX < 0 || clientY < 0 || clientX > viewport.width || clientY > viewport.height;
}

function isPointInTopHud(clientX: number, clientY: number, target: EventTarget | null): boolean {
  if (target instanceof Element && target.closest('.cc-top-hud')) {
    return true;
  }
  const topHud = typeof document !== 'undefined' ? document.querySelector('.cc-top-hud') : null;
  if (!topHud) {
    return false;
  }
  const rect = topHud.getBoundingClientRect();
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    clientX >= rect.left &&
    clientX <= rect.right &&
    clientY >= rect.top &&
    clientY <= rect.bottom
  );
}

function isPointInPopoutZone(
  clientX: number,
  clientY: number,
  target: EventTarget | null,
  viewport = getViewportSize(),
): boolean {
  if (isPointOutsideViewport(clientX, clientY, viewport)) {
    return true;
  }
  if (isPointInTopHud(clientX, clientY, target)) {
    return true;
  }
  // Synthetic or cancelled DragEvents default to (0, 0); treat (0, 0) as non-boundary
  // unless it was explicitly over Top HUD (checked above).
  if (clientX === 0 && clientY === 0) {
    return false;
  }
  return (
    clientX <= POPOUT_EDGE_THRESHOLD ||
    clientX >= viewport.width - POPOUT_EDGE_THRESHOLD ||
    clientY >= viewport.height - POPOUT_EDGE_THRESHOLD
  );
}

function computeSplitDropEdge(clientX: number, rect: DOMRect): EditorSplitDirection | null {
  if (rect.width <= 0) {
    return null;
  }
  const relX = (clientX - rect.left) / rect.width;
  if (relX < 0 || relX > 1) {
    return null;
  }
  if (relX <= SPLIT_EDGE_THRESHOLD) {
    return 'left';
  }
  if (relX >= 1 - SPLIT_EDGE_THRESHOLD) {
    return 'right';
  }
  return null;
}

export interface PaneWorkspaceProps {
  editorLayout: DockedWorkbenchLayout['editor'];
  playerFiles: readonly PlayerFileRecord[];
  dirtyPaths: ReadonlySet<string>;
  registry?: CurriculumRegistry;
  activeStageId?: string;
  simStatus: SimulationStatus;
  displayedSnapshot: SimulationSnapshot;
  isSnapshotCursorActive: boolean;
  breakpoints: readonly { file: string; line: number }[];
  jumpToLocation: EditorJumpLocation | null;
  onJumpHandled?: (seq: number) => void;
  onUpdateLayout: (
    updater: (prev: DockedWorkbenchLayout) => DockedWorkbenchLayout,
    immediate?: boolean,
  ) => void;
  onCodeChange: (filePath: string, nextCode: string) => void;
  onToggleBreakpoint: (filePath: string, line: number) => void;
  onDebugContinue: () => void;
  onDebugStepOver: () => void;
  onDebugStepInto: () => void;
  onDebugStepInstruction: () => void;
  onOpenManualSection: (manualSectionId: string) => void;
  onPopOutTab?: (paneId: EditorPaneId, tabIndex: number) => void;
  onGoToDefinition?: (filePath: string, offset: number) => void;
  onFindReferences?: (filePath: string, offset: number) => void;
  getHoverLinkRange?: (filePath: string, offset: number) => { from: number; to: number } | null;
  getSymbolHoverInfo?: (filePath: string, offset: number) => SymbolHoverInfo | null;
  getCompletions?: (filePath: string, context: CompletionContext) => CompletionResult | null;
  diagnostics?: readonly BuildDiagnostic[];
  referencesPeek?: FindReferencesResult | null;
  onSelectReference?: (ref: SymbolReference) => void;
  onCloseReferencesPeek?: () => void;
  onCursorChange?: (filePath: string, line: number, column: number) => void;
  onNavigateBack?: () => void;
  onNavigateForward?: () => void;
}

function getTabLabel(
  tab: EditorTabKind,
  registry?: CurriculumRegistry,
  activeStageId?: string,
): string {
  if (tab.kind === 'file') {
    return tab.path;
  }
  if (registry) {
    if (tab.tab === 'concepts') {
      return registry.getConceptEntry(tab.sectionId, activeStageId)?.title ?? tab.sectionId;
    }
    return registry.getManualSection(tab.sectionId, activeStageId)?.title ?? tab.sectionId;
  }
  return `${tab.tab}:${tab.sectionId}`;
}

function getTabKey(tab: EditorTabKind): string {
  return tab.kind === 'file' ? `file:${tab.path}` : `doc:${tab.tab}:${tab.sectionId}`;
}

export function PaneWorkspace({
  editorLayout,
  playerFiles,
  dirtyPaths,
  registry,
  activeStageId,
  simStatus,
  displayedSnapshot,
  isSnapshotCursorActive,
  breakpoints,
  jumpToLocation,
  onJumpHandled,
  onUpdateLayout,
  onCodeChange,
  onToggleBreakpoint,
  onDebugContinue,
  onDebugStepOver,
  onDebugStepInto,
  onDebugStepInstruction,
  onOpenManualSection,
  onPopOutTab,
  onGoToDefinition,
  onFindReferences,
  getHoverLinkRange,
  getSymbolHoverInfo,
  getCompletions,
  diagnostics,
  referencesPeek,
  onSelectReference,
  onCloseReferencesPeek,
  onCursorChange,
  onNavigateBack,
  onNavigateForward,
}: PaneWorkspaceProps) {
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const splitDragRef = useRef<{ pointerId: number } | null>(null);
  const draggedTabRef = useRef<{ paneId: EditorPaneId; index: number } | null>(null);
  const droppedInPaneRef = useRef(false);
  const popoutDropPreviewRef = useRef(false);
  const onPopOutTabRef = useRef(onPopOutTab);
  onPopOutTabRef.current = onPopOutTab;
  const [dragOverPane, setDragOverPane] = useState<EditorPaneId | null>(null);
  const [splitDropPreview, setSplitDropPreview] = useState<EditorSplitDirection | null>(null);
  const [bodyDropTargetPane, setBodyDropTargetPane] = useState<EditorPaneId | null>(null);
  const [popoutDropPreview, setPopoutDropPreview] = useState(false);
  const [tabContextMenu, setTabContextMenu] = useState<{
    paneId: EditorPaneId;
    index: number;
    x: number;
    y: number;
  } | null>(null);
  const hasSecondaryPane = editorLayout.secondaryPane !== null;
  const publicSystemHeaders = useMemo(
    () => getPublicSystemHeadersForStage(activeStageId),
    [activeStageId],
  );

  useEffect(() => {
    if (!tabContextMenu) {
      return;
    }
    const dismiss = () => setTabContextMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setTabContextMenu(null);
      }
    };
    window.addEventListener('click', dismiss);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', dismiss);
      window.removeEventListener('keydown', onKey);
    };
  }, [tabContextMenu]);

  useEffect(() => {
    const computeRatio = (clientX: number): number | null => {
      const rect = workspaceRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) {
        return null;
      }
      return (clientX - rect.left) / rect.width;
    };
    const handlePointerMove = (e: PointerEvent) => {
      if (!splitDragRef.current || e.pointerId !== splitDragRef.current.pointerId) {
        return;
      }
      const nextRatio = computeRatio(e.clientX);
      if (nextRatio !== null) {
        onUpdateLayout((prev) => setEditorSplitRatio(prev, nextRatio, getViewportSize()), false);
      }
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (!splitDragRef.current || e.pointerId !== splitDragRef.current.pointerId) {
        return;
      }
      splitDragRef.current = null;
      const nextRatio = computeRatio(e.clientX);
      if (nextRatio !== null) {
        onUpdateLayout((prev) => setEditorSplitRatio(prev, nextRatio, getViewportSize()), true);
      }
    };
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [onUpdateLayout]);

  const handleStartSplitDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    splitDragRef.current = { pointerId: e.pointerId };
  };

  const resolveDragSource = (e: DragEvent<HTMLElement>): { paneId: EditorPaneId; index: number } | null => {
    const raw = e.dataTransfer?.getData('application/x-cc-tab');
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as { paneId?: EditorPaneId; index?: number };
        if (
          (parsed.paneId === 'primary' || parsed.paneId === 'secondary') &&
          typeof parsed.index === 'number'
        ) {
          return { paneId: parsed.paneId, index: parsed.index };
        }
      } catch {
        // Ignore malformed drag payload and fall back to ref
      }
    }
    return draggedTabRef.current;
  };

  const updatePopoutPreview = (next: boolean) => {
    if (popoutDropPreviewRef.current !== next) {
      popoutDropPreviewRef.current = next;
      setPopoutDropPreview(next);
    }
  };

  const clearDragState = () => {
    draggedTabRef.current = null;
    setDragOverPane(null);
    setSplitDropPreview(null);
    setBodyDropTargetPane(null);
    updatePopoutPreview(false);
  };

  useEffect(() => {
    const handleWindowDragOver = (e: globalThis.DragEvent) => {
      if (!draggedTabRef.current || !onPopOutTabRef.current) {
        return;
      }
      if (e.target instanceof Node && workspaceRef.current?.contains(e.target)) {
        return;
      }
      const inPopoutZone = isPointInPopoutZone(e.clientX, e.clientY, e.target);
      if (inPopoutZone) {
        e.preventDefault();
        if (e.dataTransfer) {
          e.dataTransfer.dropEffect = 'move';
        }
        setDragOverPane(null);
        setSplitDropPreview(null);
        setBodyDropTargetPane(null);
        updatePopoutPreview(true);
      } else {
        updatePopoutPreview(false);
      }
    };

    const handleWindowDragLeave = (e: globalThis.DragEvent) => {
      if (!draggedTabRef.current || !onPopOutTabRef.current) {
        return;
      }
      if (
        e.relatedTarget === null &&
        (e.target === document ||
          e.target === document.documentElement ||
          isPointOutsideViewport(e.clientX, e.clientY))
      ) {
        updatePopoutPreview(true);
      }
    };

    const handleWindowDrop = (e: globalThis.DragEvent) => {
      const dragged = draggedTabRef.current;
      const popOut = onPopOutTabRef.current;
      if (!dragged || !popOut) {
        return;
      }
      if (e.target instanceof Node && workspaceRef.current?.contains(e.target)) {
        return;
      }
      const inPopoutZone =
        popoutDropPreviewRef.current ||
        isPointInPopoutZone(e.clientX, e.clientY, e.target);
      if (!inPopoutZone) {
        return;
      }
      e.preventDefault();
      droppedInPaneRef.current = true;
      clearDragState();
      popOut(dragged.paneId, dragged.index);
    };

    window.addEventListener('dragover', handleWindowDragOver);
    window.addEventListener('dragleave', handleWindowDragLeave);
    window.addEventListener('drop', handleWindowDrop);
    return () => {
      window.removeEventListener('dragover', handleWindowDragOver);
      window.removeEventListener('dragleave', handleWindowDragLeave);
      window.removeEventListener('drop', handleWindowDrop);
    };
  }, []);

  const handleTabDrop = (
    e: DragEvent<HTMLElement>,
    targetPane: EditorPaneId,
    targetIndex?: number,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    droppedInPaneRef.current = true;
    const source = resolveDragSource(e);
    clearDragState();
    if (!source) {
      return;
    }
    if (source.paneId === targetPane) {
      if (targetIndex !== undefined && source.index !== targetIndex) {
        onUpdateLayout((prev) =>
          reorderEditorTab(prev, targetPane, source.index, targetIndex, getViewportSize()),
        );
      }
      return;
    }
    onUpdateLayout((prev) =>
      moveEditorTabToPane(prev, source.paneId, source.index, targetPane, targetIndex, getViewportSize()),
    );
  };

  const renderPane = (paneId: EditorPaneId, pane: EditorPaneState) => {
    const isActivePane = editorLayout.activePane === paneId;
    const activeTab = pane.tabs[pane.activeTabIndex];
    const activeFilePath = activeTab?.kind === 'file' ? activeTab.path : null;
    const resolvedFile = activeFilePath
      ? resolveEditorFile(activeFilePath, playerFiles, publicSystemHeaders)
      : { content: null, isPublicSystemHeader: false };
    const isActivePublicHeader = resolvedFile.isPublicSystemHeader;
    const activeFileContent = resolvedFile.content;

    const paneBreakpoints = activeFilePath
      ? breakpoints.filter((bp) => bp.file === activeFilePath).map((bp) => bp.line)
      : [];

    const executionLine =
      activeFilePath &&
      (displayedSnapshot.status === 'paused' || displayedSnapshot.status === 'fault') &&
      displayedSnapshot.location &&
      debugPathsMatch(displayedSnapshot.location.file, activeFilePath)
        ? displayedSnapshot.location.line
        : null;

    const paneStyle =
      paneId === 'primary' && hasSecondaryPane
        ? { flexBasis: `${editorLayout.splitRatio * 100}%`, flexGrow: 0, flexShrink: 0 }
        : undefined;

    return (
      <section
        className={`cc-editor-pane ${isActivePane ? 'is-active-pane' : ''}`}
        data-testid={`editor-pane-${paneId}`}
        style={paneStyle}
        onMouseDown={() => {
          if (!isActivePane) {
            onUpdateLayout((prev) => setActiveEditorPane(prev, paneId, getViewportSize()));
          }
        }}
      >
        <div
          className={`cc-tab-bar ${dragOverPane === paneId ? 'is-drag-over' : ''}`}
          data-testid={`editor-tab-bar-${paneId}`}
          onDragOver={(e) => {
            e.preventDefault();
            updatePopoutPreview(false);
            if (dragOverPane !== paneId) {
              setDragOverPane(paneId);
            }
          }}
          onDragLeave={() => {
            if (dragOverPane === paneId) {
              setDragOverPane(null);
            }
          }}
          onDrop={(e) => handleTabDrop(e, paneId)}
        >
          <div className="cc-tab-list" role="tablist" aria-label={`${paneId} editor tabs`}>
            {pane.tabs.map((tab, index) => {
              const isActiveTab = index === pane.activeTabIndex;
              const label = getTabLabel(tab, registry, activeStageId);
              const isReadOnlyTab = tab.kind === 'file' && isPublicSystemHeaderPath(tab.path);
              const isDirty = tab.kind === 'file' && !isReadOnlyTab && dirtyPaths.has(tab.path);
              return (
                <div
                  key={getTabKey(tab)}
                  className={`cc-editor-tab ${isActiveTab ? 'is-active' : ''}`}
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isActiveTab}
                    className="cc-editor-tab-btn"
                    data-testid={`editor-tab-${paneId}-${index}`}
                    data-tab-kind={tab.kind}
                    data-dirty={isDirty ? 'true' : undefined}
                    data-readonly={isReadOnlyTab ? 'true' : undefined}
                    title={label}
                    draggable
                    onDragStart={(e) => {
                      droppedInPaneRef.current = false;
                      draggedTabRef.current = { paneId, index };
                      if (e.dataTransfer) {
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData(
                          'application/x-cc-tab',
                          JSON.stringify({ paneId, index }),
                        );
                      }
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      updatePopoutPreview(false);
                    }}
                    onDrop={(e) => handleTabDrop(e, paneId, index)}
                    onDragEnd={(e) => {
                      const dragged = draggedTabRef.current;
                      const droppedInside = droppedInPaneRef.current;
                      const wasPopoutPreview = popoutDropPreviewRef.current;
                      droppedInPaneRef.current = false;
                      clearDragState();
                      if (!droppedInside && dragged && onPopOutTab) {
                        const hasExplicitCoords = e.clientX !== 0 || e.clientY !== 0;
                        const shouldPopOut = hasExplicitCoords
                          ? isPointInPopoutZone(e.clientX, e.clientY, e.target)
                          : wasPopoutPreview;
                        if (shouldPopOut) {
                          onPopOutTab(dragged.paneId, dragged.index);
                        }
                      }
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setTabContextMenu({
                        paneId,
                        index,
                        x: e.clientX,
                        y: e.clientY,
                      });
                    }}
                    onClick={() =>
                      onUpdateLayout((prev) =>
                        selectEditorTab(prev, paneId, index, getViewportSize()),
                      )
                    }
                  >
                    <EditorTabIcon
                      target={tab.kind === 'file' ? { kind: 'file', path: tab.path } : { kind: 'doc' }}
                    />
                    <span
                      className="cc-editor-tab-label"
                      data-testid={isActivePane && isActiveTab ? 'active-editor-file' : undefined}
                    >
                      {label}
                    </span>
                    {isReadOnlyTab && (
                      <span
                        className="cc-tab-readonly-badge"
                        data-testid={`readonly-tab-${paneId}-${index}`}
                        aria-label="Read-Only"
                      >
                        Read-Only
                      </span>
                    )}
                    {isDirty && (
                      <span
                        className="cc-tab-dirty-dot"
                        data-testid={`dirty-tab-${paneId}-${index}`}
                        aria-label="Unsaved changes"
                      >
                        ●
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    className="cc-editor-tab-close"
                    data-testid={`close-tab-${paneId}-${index}`}
                    aria-label={`Close ${label}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateLayout((prev) =>
                        closeEditorTab(prev, paneId, index, getViewportSize()),
                      );
                    }}
                  >
                    <WorkbenchIcon name="close" size={12} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {isActivePane && (simStatus === 'paused' || isSnapshotCursorActive) && (
          <div className="cc-debug-toolbar" data-testid="debug-toolbar">
            {simStatus === 'paused' && (
              <>
                <span className="cc-debug-badge">PAUSED</span>
                <button
                  type="button"
                  className="cc-debug-btn"
                  data-testid="debug-continue-btn"
                  onClick={onDebugContinue}
                >
                  Continue
                </button>
                <button
                  type="button"
                  className="cc-debug-btn"
                  data-testid="debug-step-over-btn"
                  onClick={onDebugStepOver}
                >
                  Step Over
                </button>
                <button
                  type="button"
                  className="cc-debug-btn"
                  data-testid="debug-step-into-btn"
                  onClick={onDebugStepInto}
                >
                  Step Into
                </button>
                <button
                  type="button"
                  className="cc-debug-btn"
                  data-testid="debug-step-inst-btn"
                  onClick={onDebugStepInstruction}
                >
                  Inst Step (1 cyc)
                </button>
              </>
            )}
            {isSnapshotCursorActive && (
              <span className="cc-snapshot-readonly-badge" data-testid="snapshot-cursor-readonly">
                Snapshot Cursor (Read-Only)
              </span>
            )}
          </div>
        )}

        <div
          className={`cc-editor-body ${bodyDropTargetPane === paneId ? 'is-body-drop-target' : ''}`}
          data-testid={`editor-body-${paneId}`}
          onDragOver={(e) => {
            const isTabDrag =
              draggedTabRef.current !== null ||
              Boolean(e.dataTransfer?.types?.includes('application/x-cc-tab'));
            if (!isTabDrag) {
              return;
            }
            updatePopoutPreview(false);
            if (hasSecondaryPane) {
              if (draggedTabRef.current && draggedTabRef.current.paneId === paneId) {
                return;
              }
              e.preventDefault();
              if (bodyDropTargetPane !== paneId) {
                setBodyDropTargetPane(paneId);
              }
              return;
            }
            e.preventDefault();
            const nextEdge = computeSplitDropEdge(e.clientX, e.currentTarget.getBoundingClientRect());
            if (nextEdge !== splitDropPreview) {
              setSplitDropPreview(nextEdge);
            }
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setSplitDropPreview(null);
              if (bodyDropTargetPane === paneId) {
                setBodyDropTargetPane(null);
              }
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            droppedInPaneRef.current = true;
            const source = resolveDragSource(e);
            if (hasSecondaryPane) {
              clearDragState();
              if (!source || source.paneId === paneId) {
                return;
              }
              onUpdateLayout((prev) =>
                moveEditorTabToPane(prev, source.paneId, source.index, paneId, undefined, getViewportSize()),
              );
              return;
            }
            const edge = computeSplitDropEdge(e.clientX, e.currentTarget.getBoundingClientRect());
            clearDragState();
            if (source && edge) {
              onUpdateLayout((prev) =>
                splitEditorPaneByDrop(prev, source.paneId, source.index, edge, getViewportSize()),
              );
            }
          }}
        >
          {!hasSecondaryPane && splitDropPreview && (
            <div
              className={`cc-editor-split-preview is-${splitDropPreview}`}
              data-testid={`editor-split-preview-${splitDropPreview}`}
              aria-hidden="true"
            />
          )}
          {activeFilePath && activeFileContent !== null ? (
            (() => {
              const effectiveJumpLocation =
                isActivePane &&
                jumpToLocation &&
                (!jumpToLocation.filePath || jumpToLocation.filePath === activeFilePath)
                  ? jumpToLocation
                  : null;
              const isReadOnly = isSnapshotCursorActive || isActivePublicHeader;
              const handleEditorChange = (nextCode: string) => {
                if (!isActivePublicHeader) {
                  onCodeChange(activeFilePath, nextCode);
                }
              };

              if (isMarkdownFilePath(activeFilePath)) {
                return (
                  <MarkdownFileEditor
                    value={activeFileContent}
                    filePath={activeFilePath}
                    readOnly={isReadOnly}
                    jumpToLocation={effectiveJumpLocation}
                    onJumpHandled={onJumpHandled}
                    onChange={handleEditorChange}
                  />
                );
              }

              return (
                <CodeMirrorEditor
                  value={activeFileContent}
                  filePath={activeFilePath}
                  diagnostics={diagnostics}
                  isMakefile={activeFilePath === 'Makefile'}
                  jumpToLocation={effectiveJumpLocation}
                  onJumpHandled={onJumpHandled}
                  breakpoints={paneBreakpoints}
                  executionLine={executionLine}
                  readOnly={isReadOnly}
                  onToggleBreakpoint={(line) => onToggleBreakpoint(activeFilePath, line)}
                  onGoToDefinition={
                    onGoToDefinition ? (offset) => onGoToDefinition(activeFilePath, offset) : undefined
                  }
                  onFindReferences={
                    onFindReferences ? (offset) => onFindReferences(activeFilePath, offset) : undefined
                  }
                  getHoverLinkRange={
                    getHoverLinkRange ? (offset) => getHoverLinkRange(activeFilePath, offset) : undefined
                  }
                  getSymbolHoverInfo={
                    getSymbolHoverInfo
                      ? (offset) => getSymbolHoverInfo(activeFilePath, offset)
                      : undefined
                  }
                  getCompletions={
                    getCompletions
                      ? (context) => getCompletions(activeFilePath, context)
                      : undefined
                  }
                  onCursorChange={
                    onCursorChange
                      ? (line, column) => onCursorChange(activeFilePath, line, column)
                      : undefined
                  }
                  onNavigateBack={onNavigateBack}
                  onNavigateForward={onNavigateForward}
                  onChange={handleEditorChange}
                />
              );
            })()
          ) : activeFilePath ? (
            <div className="cc-editor-empty" data-testid={`editor-empty-${paneId}`}>
              열 수 없는 파일입니다.
            </div>
          ) : activeTab?.kind === 'doc' && registry ? (
            <div className="cc-editor-doc-view" data-testid={`editor-doc-view-${paneId}`}>
              {activeTab.tab === 'concepts' ? (
                (() => {
                  const concept = registry.getConceptEntry(activeTab.sectionId, activeStageId);
                  if (!concept) {
                    return <div className="cc-ds-empty">용어를 찾을 수 없습니다.</div>;
                  }
                  const relatedSection = concept.relatedManualSectionId
                    ? registry.resolveManualSection(concept.relatedManualSectionId, activeStageId)
                    : undefined;
                  return (
                    <ConceptDetailView
                      concept={concept}
                      relatedSection={relatedSection}
                      onOpenRelatedSection={(sec) => onOpenManualSection(sec.id)}
                    />
                  );
                })()
              ) : (
                (() => {
                  const section = registry.getManualSection(activeTab.sectionId, activeStageId);
                  if (!section) {
                    return <div className="cc-ds-empty">문서 섹션을 찾을 수 없습니다.</div>;
                  }
                  const relatedSection = section.relatedSectionId
                    ? registry.resolveManualSection(section.relatedSectionId, activeStageId)
                    : undefined;
                  return (
                    <SectionDetailView
                      section={section}
                      relatedSection={relatedSection}
                      onOpenRelatedSection={(sec) => onOpenManualSection(sec.id)}
                    />
                  );
                })()
              )}
            </div>
          ) : (
            <div className="cc-editor-empty" data-testid={`editor-empty-${paneId}`}>
              열린 에디터 탭이 없습니다. Explorer에서 파일을 선택하세요.
            </div>
          )}
          {isActivePane && referencesPeek && onSelectReference && onCloseReferencesPeek && (
            <ReferencesPeekOverlay
              result={referencesPeek}
              onSelectReference={onSelectReference}
              onClose={onCloseReferencesPeek}
            />
          )}
        </div>
      </section>
    );
  };

  return (
    <div
      ref={workspaceRef}
      className={`cc-editor-area cc-pane-workspace ${hasSecondaryPane ? 'is-split' : ''}`}
      data-testid="pane-workspace"
    >
      {renderPane('primary', editorLayout.primaryPane)}
      {editorLayout.secondaryPane && (
        <>
          <div
            className="cc-sash cc-sash-vertical cc-pane-split-sash"
            data-testid="editor-split-sash"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize editor panes"
            onPointerDown={handleStartSplitDrag}
            onDoubleClick={() =>
              onUpdateLayout(
                (prev) => setEditorSplitRatio(prev, DEFAULT_EDITOR_SPLIT_RATIO, getViewportSize()),
                true,
              )
            }
          />
          {renderPane('secondary', editorLayout.secondaryPane)}
        </>
      )}
      {popoutDropPreview && (
        <div
          className="cc-tab-popout-badge"
          data-testid="tab-popout-drop-badge"
          role="status"
        >
          ↗ 놓으면 새 창으로 분리
        </div>
      )}
      {tabContextMenu && (
        <div
          className="cc-tab-context-menu"
          data-testid="tab-context-menu"
          style={{ left: tabContextMenu.x, top: tabContextMenu.y }}
          role="menu"
        >
          {onPopOutTab && (
            <button
              type="button"
              role="menuitem"
              className="cc-tab-context-item"
              data-testid="tab-context-popout"
              onClick={() => {
                onPopOutTab(tabContextMenu.paneId, tabContextMenu.index);
                setTabContextMenu(null);
              }}
            >
              ↗ 새 창으로 분리
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            className="cc-tab-context-item"
            data-testid="tab-context-split-right"
            onClick={() => {
              const { paneId, index } = tabContextMenu;
              onUpdateLayout((prev) =>
                paneId === 'primary'
                  ? splitEditorPane(prev, getViewportSize(), index)
                  : selectEditorTab(prev, 'secondary', index, getViewportSize()),
              );
              setTabContextMenu(null);
            }}
          >
            ◫ 오른쪽으로 분할
          </button>
        </div>
      )}
    </div>
  );
}
