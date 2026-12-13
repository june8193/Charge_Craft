import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { debugPathsMatch } from '../../core/build/ElfParser';
import { CurriculumRegistry, DEFAULT_STAGE_ID } from '../../core/curriculum/CurriculumRegistry';
import type { NavigationLocation } from '../../core/editor/NavigationHistory';
import {
  getPublicSystemHeadersForStage,
  resolveEditorFile,
} from '../../core/starter/systemOverlay';
import type {
  AuxiliarySyncState,
  AuxiliaryWindowTarget,
  WorkspaceBridgeApi,
} from '../../main/ipcContract';
import { CodeMirrorEditor, type EditorJumpLocation } from './CodeMirrorEditor';
import { isMarkdownFilePath, MarkdownFileEditor } from './MarkdownFileEditor';
import { ConceptDetailView, SectionDetailView } from './FloatingDatasheet';
import { OscilloscopePanel } from './OscilloscopePanel';
import { ReferencesPeekOverlay } from './ReferencesPeekOverlay';
import { TitleBar } from './TitleBar';
import { EditorTabIcon, type EditorTabIconTarget } from './WorkbenchIcons';
import { formatWindowTitle } from '../../main/windowChrome';
import { useCWorkspaceIntelligence } from './useCWorkspaceIntelligence';

export interface AuxiliaryWindowViewProps {
  bridge: WorkspaceBridgeApi;
  windowId: string;
  target: AuxiliaryWindowTarget;
}

export function AuxiliaryWindowView({
  bridge,
  windowId,
  target,
}: AuxiliaryWindowViewProps) {
  const registry = useMemo(() => new CurriculumRegistry(), []);
  const [syncState, setSyncState] = useState<AuxiliarySyncState | null>(null);
  const [appVersion, setAppVersion] = useState('');

  useEffect(() => {
    let active = true;
    void bridge.getAppVersion().then((ver) => {
      if (active && ver) {
        setAppVersion(ver);
      }
    });
    const unsub = bridge.onAuxiliaryStateSync((nextState) => {
      setSyncState(nextState);
    });
    bridge.requestAuxiliarySync(windowId);
    return () => {
      active = false;
      unsub();
    };
  }, [bridge, windowId]);

  const handleCloseToMain = () => {
    void bridge.closeAuxiliaryWindow(windowId);
  };

  const stageId = syncState?.activeStageId ?? DEFAULT_STAGE_ID;
  const docEntry = useMemo(() => {
    if (target.kind !== 'doc') {
      return null;
    }
    if (target.tab === 'concepts') {
      const concept = registry.getConceptEntry(target.sectionId, stageId);
      const relatedSection = concept?.relatedManualSectionId
        ? registry.resolveManualSection(concept.relatedManualSectionId, stageId)
        : undefined;
      return { kind: 'concepts' as const, concept, relatedSection };
    }
    return {
      kind: 'manual' as const,
      section: registry.getManualSection(target.sectionId, stageId),
    };
  }, [registry, stageId, target]);

  const title =
    target.kind === 'file'
      ? target.path
      : target.kind === 'doc'
        ? docEntry?.kind === 'concepts'
          ? (docEntry.concept?.title ?? target.sectionId)
          : (docEntry?.section?.title ?? target.sectionId)
        : 'Oscilloscope';

  const publicSystemHeaders = useMemo(() => getPublicSystemHeadersForStage(stageId), [stageId]);
  const cursorLocationRef = useRef<{ line: number; column: number }>({ line: 1, column: 1 });
  const [localJumpToLocation, setLocalJumpToLocation] = useState<EditorJumpLocation | null>(null);
  const lastAuxJumpSeqRef = useRef(0);

  const triggerLocalJump = useCallback((line: number, column?: number | null) => {
    setLocalJumpToLocation((prev) => ({
      line,
      column,
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, []);

  useEffect(() => {
    const auxJump = syncState?.auxJumpToLocation;
    if (
      !auxJump ||
      target.kind !== 'file' ||
      auxJump.filePath !== target.path ||
      auxJump.seq <= lastAuxJumpSeqRef.current
    ) {
      return;
    }
    lastAuxJumpSeqRef.current = auxJump.seq;
    triggerLocalJump(auxJump.line, auxJump.column);
  }, [syncState?.auxJumpToLocation, target, triggerLocalJump]);

  const getCurrentActiveLocation = useCallback((): NavigationLocation | null => {
    if (target.kind !== 'file') {
      return null;
    }
    return {
      file: target.path,
      line: cursorLocationRef.current.line,
      column: cursorLocationRef.current.column,
    };
  }, [target]);

  const handleNavigateToLocation = useCallback(
    (navTarget: NavigationLocation) => {
      if (target.kind !== 'file') {
        return;
      }
      if (navTarget.file === target.path) {
        triggerLocalJump(navTarget.line, navTarget.column);
        return;
      }
      bridge.sendAuxiliaryCommand({
        type: 'navigate-to-location',
        target: navTarget,
        origin: {
          file: target.path,
          line: cursorLocationRef.current.line,
          column: cursorLocationRef.current.column,
        },
      });
    },
    [bridge, target, triggerLocalJump],
  );

  const handleCursorChange = useCallback((_filePath: string, line: number, column: number) => {
    cursorLocationRef.current = { line, column };
  }, []);

  const { intelligence } = useCWorkspaceIntelligence({
    playerFiles: syncState?.playerFiles ?? [],
    stageId,
    includeDirs: syncState?.includeDirs,
    diagnostics: syncState?.diagnostics,
    getCurrentActiveLocation,
    onNavigateToLocation: handleNavigateToLocation,
    onCursorChange: handleCursorChange,
  });
  const resolvedFile =
    target.kind === 'file'
      ? resolveEditorFile(target.path, syncState?.playerFiles ?? [], publicSystemHeaders)
      : { content: null, isPublicSystemHeader: false };
  const isPublicSystemHeader = resolvedFile.isPublicSystemHeader;

  const isDirty =
    target.kind === 'file' &&
    !isPublicSystemHeader &&
    Boolean(syncState?.dirtyPaths.includes(target.path));

  const fileContent = resolvedFile.content ?? '';

  const fileBreakpoints =
    target.kind === 'file' && syncState
      ? syncState.breakpoints
          .filter((bp) => bp.file === target.path)
          .map((bp) => bp.line)
      : [];

  const executionLine =
    target.kind === 'file' &&
    syncState &&
    (syncState.displayedSnapshot.status === 'paused' ||
      syncState.displayedSnapshot.status === 'fault') &&
    syncState.displayedSnapshot.location &&
    debugPathsMatch(syncState.displayedSnapshot.location.file, target.path)
      ? syncState.displayedSnapshot.location.line
      : null;

  const iconTarget: EditorTabIconTarget =
    target.kind === 'file'
      ? { kind: 'file', path: target.path }
      : target.kind === 'doc'
        ? { kind: 'doc' }
        : { kind: 'scope' };

  return (
    <div className="cc-aux-window" data-testid="auxiliary-window-view">
      <TitleBar title={`${formatWindowTitle(appVersion)} — ${title}`} />
      <header className="cc-aux-header">
        <div className="cc-aux-title-group">
          <EditorTabIcon target={iconTarget} />
          <span className="cc-aux-title" data-testid="aux-editor-title">
            {title}
          </span>
          {isDirty && (
            <span
              className="cc-tab-dirty-dot"
              data-testid="aux-dirty-indicator"
              aria-label="Unsaved changes"
            >
              ●
            </span>
          )}
          {isPublicSystemHeader && (
            <span
              className="cc-tab-readonly-badge"
              data-testid="aux-readonly-badge"
              aria-label="Read-Only"
            >
              Read-Only
            </span>
          )}
          {syncState?.isSnapshotCursorActive && (
            <span
              className="cc-snapshot-readonly-badge"
              data-testid="aux-snapshot-cursor-readonly"
            >
              Snapshot Cursor (Read-Only)
            </span>
          )}
        </div>
        <button
          type="button"
          className="cc-action-btn"
          data-testid="aux-close-tab-btn"
          onClick={handleCloseToMain}
        >
          × 메인으로 복귀
        </button>
      </header>

      <main className="cc-aux-body">
        {!syncState ? (
          <div className="cc-editor-empty">메인 창과 동기화 중…</div>
        ) : target.kind === 'file' ? (
          isMarkdownFilePath(target.path) ? (
            <MarkdownFileEditor
              value={fileContent}
              filePath={target.path}
              readOnly={syncState.isSnapshotCursorActive || isPublicSystemHeader}
              onChange={(nextCode) => {
                if (!isPublicSystemHeader) {
                  bridge.sendAuxiliaryCommand({
                    type: 'code-change',
                    filePath: target.path,
                    content: nextCode,
                  });
                }
              }}
            />
          ) : (
            <CodeMirrorEditor
              value={fileContent}
              filePath={target.path}
              diagnostics={syncState.diagnostics}
              isMakefile={target.path === 'Makefile'}
              jumpToLocation={localJumpToLocation}
              breakpoints={fileBreakpoints}
              executionLine={executionLine}
              readOnly={syncState.isSnapshotCursorActive || isPublicSystemHeader}
              onGoToDefinition={(offset) => intelligence.goToDefinition(target.path, offset)}
              onFindReferences={(offset) => intelligence.findReferences(target.path, offset)}
              getHoverLinkRange={(offset) => intelligence.getHoverLinkRange(target.path, offset)}
              getSymbolHoverInfo={(offset) => intelligence.getSymbolHoverInfo(target.path, offset)}
              getCompletions={(context) => intelligence.getCompletions(target.path, context)}
              onCursorChange={(line, column) => intelligence.onCursorChange?.(target.path, line, column)}
              onToggleBreakpoint={(line) =>
                bridge.sendAuxiliaryCommand({
                  type: 'toggle-breakpoint',
                  filePath: target.path,
                  line,
                })
              }
              onChange={(nextCode) => {
                if (!isPublicSystemHeader) {
                  bridge.sendAuxiliaryCommand({
                    type: 'code-change',
                    filePath: target.path,
                    content: nextCode,
                  });
                }
              }}
            />
          )
        ) : docEntry ? (
          <div className="cc-editor-doc-view">
            {docEntry.kind === 'concepts' ? (
              docEntry.concept ? (
                <ConceptDetailView
                  concept={docEntry.concept}
                  relatedSection={docEntry.relatedSection}
                  onOpenRelatedSection={(sec) =>
                    bridge.sendAuxiliaryCommand({
                      type: 'open-manual-section',
                      manualSectionId: sec.id,
                    })
                  }
                />
              ) : (
                <div className="cc-ds-empty">용어를 찾을 수 없습니다.</div>
              )
            ) : docEntry.section ? (
              <SectionDetailView
                section={docEntry.section}
                relatedSection={
                  docEntry.section.relatedSectionId
                    ? registry.resolveManualSection(
                        docEntry.section.relatedSectionId,
                        syncState.activeStageId,
                      )
                    : undefined
                }
                onOpenRelatedSection={(sec) =>
                  bridge.sendAuxiliaryCommand({
                    type: 'open-manual-section',
                    manualSectionId: sec.id,
                  })
                }
              />
            ) : (
              <div className="cc-ds-empty">문서 섹션을 찾을 수 없습니다.</div>
            )}
          </div>
        ) : (
          <OscilloscopePanel
            stageId={syncState.activeStageId}
            simStatus={syncState.simStatus}
            frames={syncState.scopeFrames}
            cursorSnapshot={syncState.cursorSnapshot}
            onSelectSnapshotCycle={(cycle) =>
              bridge.sendAuxiliaryCommand({
                type: 'select-snapshot-cycle',
                cycle,
              })
            }
          />
        )}
        {target.kind === 'file' && intelligence.referencesPeek && (
          <ReferencesPeekOverlay
            result={intelligence.referencesPeek}
            onSelectReference={intelligence.selectReference}
            onClose={intelligence.closeReferencesPeek}
          />
        )}
      </main>
    </div>
  );
}
