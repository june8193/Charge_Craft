import { useEffect, useRef, useState, type DragEvent, type PointerEvent as ReactPointerEvent } from 'react';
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
import type { SimulationSnapshot, SimulationStatus } from '../../core/simulation/SimulationSession';
import { CodeMirrorEditor, type EditorJumpLocation } from './CodeMirrorEditor';
import { ConceptDetailView, SectionDetailView } from './FloatingDatasheet';
import { getViewportSize } from './viewport';

const DEFAULT_EDITOR_SPLIT_RATIO = 0.5;
const SPLIT_EDGE_THRESHOLD = 0.28;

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
  liveRegisters?: Record<string, number>;
  simStatus: SimulationStatus;
  displayedSnapshot: SimulationSnapshot;
  isSnapshotCursorActive: boolean;
  breakpoints: readonly { file: string; line: number }[];
  jumpToLocation: EditorJumpLocation | null;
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
  liveRegisters,
  simStatus,
  displayedSnapshot,
  isSnapshotCursorActive,
  breakpoints,
  jumpToLocation,
  onUpdateLayout,
  onCodeChange,
  onToggleBreakpoint,
  onDebugContinue,
  onDebugStepOver,
  onDebugStepInto,
  onDebugStepInstruction,
  onOpenManualSection,
  onPopOutTab,
}: PaneWorkspaceProps) {
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const splitDragRef = useRef<{ pointerId: number } | null>(null);
  const draggedTabRef = useRef<{ paneId: EditorPaneId; index: number } | null>(null);
  const droppedInPaneRef = useRef(false);
  const [dragOverPane, setDragOverPane] = useState<EditorPaneId | null>(null);
  const [splitDropPreview, setSplitDropPreview] = useState<EditorSplitDirection | null>(null);
  const [bodyDropTargetPane, setBodyDropTargetPane] = useState<EditorPaneId | null>(null);
  const [tabContextMenu, setTabContextMenu] = useState<{
    paneId: EditorPaneId;
    index: number;
    x: number;
    y: number;
  } | null>(null);
  const hasSecondaryPane = editorLayout.secondaryPane !== null;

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

  const clearDragState = () => {
    draggedTabRef.current = null;
    setDragOverPane(null);
    setSplitDropPreview(null);
    setBodyDropTargetPane(null);
  };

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
    const activeFile = activeFilePath
      ? playerFiles.find((f) => f.path === activeFilePath) ?? null
      : null;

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
              const isDirty = tab.kind === 'file' && dirtyPaths.has(tab.path);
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
                    }}
                    onDrop={(e) => handleTabDrop(e, paneId, index)}
                    onDragEnd={(e) => {
                      const dragged = draggedTabRef.current;
                      const droppedInside = droppedInPaneRef.current;
                      droppedInPaneRef.current = false;
                      clearDragState();
                      const isOutsideViewport =
                        e.clientX < 0 ||
                        e.clientY < 0 ||
                        e.clientX > window.innerWidth ||
                        e.clientY > window.innerHeight;
                      if (!droppedInside && dragged && isOutsideViewport) {
                        onPopOutTab?.(dragged.paneId, dragged.index);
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
                    <span
                      className="cc-editor-tab-label"
                      data-testid={isActivePane && isActiveTab ? 'active-editor-file' : undefined}
                    >
                      {label}
                    </span>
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
                    ×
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
          {activeFilePath ? (
            <CodeMirrorEditor
              value={activeFile?.content ?? ''}
              isMakefile={activeFilePath === 'Makefile'}
              jumpToLocation={isActivePane ? jumpToLocation : null}
              breakpoints={paneBreakpoints}
              executionLine={executionLine}
              readOnly={isSnapshotCursorActive}
              onToggleBreakpoint={(line) => onToggleBreakpoint(activeFilePath, line)}
              onChange={(nextCode) => onCodeChange(activeFilePath, nextCode)}
              onOpenManualSection={onOpenManualSection}
            />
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
                  return <SectionDetailView section={section} liveRegisters={liveRegisters} />;
                })()
              )}
            </div>
          ) : (
            <div className="cc-editor-empty" data-testid={`editor-empty-${paneId}`}>
              열린 에디터 탭이 없습니다. Explorer에서 파일을 선택하세요.
            </div>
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
