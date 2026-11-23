import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import type { BuildDiagnostic } from '../../core/build/DiagnosticsParser';
import type { MemoryUsageSummary } from '../../core/build/ElfParser';
import type { FloatingWindowState } from '../../core/persistence/WorkspacePersistence';
import { CodeMirrorEditor, type EditorJumpLocation } from './CodeMirrorEditor';
import { DiagnosticsDrawer, type DrawerTab } from './DiagnosticsDrawer';

interface FloatingEditorProps {
  windowState: FloatingWindowState;
  peekActive: boolean;
  folderTreeExpanded: boolean;
  activeFilePath: string;
  code: string;
  isBuilding: boolean;
  memoryUsage: MemoryUsageSummary | null;
  drawerOpen: boolean;
  drawerTab: DrawerTab;
  diagnostics: readonly BuildDiagnostic[];
  rawLog: string;
  preprocessedSource: string | null;
  jumpToLocation: EditorJumpLocation | null;
  onCodeChange: (nextCode: string) => void;
  onBuild: () => void;
  onSelectDrawerTab: (tab: DrawerTab) => void;
  onTogglePreprocessedPreview: () => void;
  onCloseDrawer: () => void;
  onSelectDiagnostic: (diagnostic: BuildDiagnostic) => void;
  onMoveWindow: (nextX: number, nextY: number) => void;
  onToggleSnapLeft: () => void;
  onMinimize: () => void;
  onToggleFolderTree: () => void;
  onFocusWindow: () => void;
}

const LOCKED_WORKSPACE_SLOTS = [
  { label: '🔒 include/', unlockHint: '1-3 해금' },
  { label: '🔒 + New File', unlockHint: 'Ch 3 해금' },
  { label: '🔒 Makefile', unlockHint: 'Ch 4 해금' },
] as const;

export function FloatingEditor({
  windowState,
  peekActive,
  folderTreeExpanded,
  activeFilePath,
  code,
  isBuilding,
  memoryUsage,
  drawerOpen,
  drawerTab,
  diagnostics,
  rawLog,
  preprocessedSource,
  jumpToLocation,
  onCodeChange,
  onBuild,
  onSelectDrawerTab,
  onTogglePreprocessedPreview,
  onCloseDrawer,
  onSelectDiagnostic,
  onMoveWindow,
  onToggleSnapLeft,
  onMinimize,
  onToggleFolderTree,
  onFocusWindow,
}: FloatingEditorProps) {
  const dragOriginRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startWinX: number;
    startWinY: number;
  } | null>(null);

  if (!windowState.isOpen || windowState.isMinimized) {
    return null;
  }

  const handleTitlebarPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button')) {
      return;
    }
    onFocusWindow();
    dragOriginRef.current = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startWinX: windowState.x,
      startWinY: windowState.y,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handleTitlebarPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const origin = dragOriginRef.current;
    if (!origin || origin.pointerId !== event.pointerId) {
      return;
    }
    const dx = event.clientX - origin.startClientX;
    const dy = event.clientY - origin.startClientY;
    onMoveWindow(origin.startWinX + dx, origin.startWinY + dy);
  };

  const handleTitlebarPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragOriginRef.current?.pointerId === event.pointerId) {
      dragOriginRef.current = null;
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    }
  };

  return (
    <section
      className={`cc-floating-window ${peekActive ? 'is-peek' : ''}`}
      data-testid="floating-main-editor"
      data-peek={String(peekActive)}
      data-snapped-left={String(windowState.isSnappedLeft)}
      style={{
        left: `${windowState.x}px`,
        top: `${windowState.y}px`,
        width: `${windowState.width}px`,
        height: `${windowState.height}px`,
        zIndex: windowState.zIndex,
      }}
      onPointerDown={onFocusWindow}
    >
      <header
        className="cc-window-titlebar"
        onPointerDown={handleTitlebarPointerDown}
        onPointerMove={handleTitlebarPointerMove}
        onPointerUp={handleTitlebarPointerUp}
      >
        <div className="cc-window-title">Main Editor — Charge Craft</div>
        <div className="cc-window-actions">
          <button
            type="button"
            className="cc-win-btn"
            aria-label="Snap Left"
            title="좌측 스냅"
            onClick={onToggleSnapLeft}
          >
            {windowState.isSnappedLeft ? 'Unsnap' : 'Snap Left'}
          </button>
          <button
            type="button"
            className="cc-win-btn"
            aria-label="Minimize Editor"
            title="최소화"
            onClick={onMinimize}
          >
            _
          </button>
        </div>
      </header>

      <div className="cc-editor-body">
        <aside className={`cc-sidebar ${folderTreeExpanded ? 'is-expanded' : 'is-collapsed'}`}>
          <button
            type="button"
            className="cc-sidebar-toggle"
            onClick={onToggleFolderTree}
            aria-expanded={folderTreeExpanded}
          >
            {folderTreeExpanded ? '▾ WORKSPACE' : '▸'}
          </button>
          {folderTreeExpanded && (
            <div className="cc-tree-list">
              <div className="cc-tree-folder">▾ src/</div>
              <button type="button" className="cc-tree-file is-active">
                {activeFilePath}
              </button>
              <div className="cc-tree-divider" />
              {LOCKED_WORKSPACE_SLOTS.map((slot) => (
                <div
                  key={slot.label}
                  className="cc-tree-locked"
                  title={`Ch 1 이후 해금 (${slot.unlockHint})`}
                >
                  <span>{slot.label}</span>
                  <span className="cc-lock-badge">{slot.unlockHint}</span>
                </div>
              ))}
            </div>
          )}
        </aside>

        <div className="cc-editor-main">
          <div className="cc-tab-bar">
            <div className="cc-tab is-active">{activeFilePath}</div>
            <div className="cc-tab-actions">
              {memoryUsage && (
                <span className="cc-memory-badge" data-testid="build-memory-usage">
                  Flash {memoryUsage.flashUsedBytes} B / 256 KB · SRAM {memoryUsage.sramUsedBytes} B / 64 KB
                </span>
              )}
              {preprocessedSource !== null && (
                <button
                  type="button"
                  className="cc-win-btn"
                  onClick={onTogglePreprocessedPreview}
                >
                  .i Preview
                </button>
              )}
              <button
                type="button"
                className="cc-build-btn"
                data-testid="build-button"
                disabled={isBuilding}
                onClick={onBuild}
              >
                {isBuilding ? 'Building...' : 'Build'}
              </button>
            </div>
          </div>
          <div className="cc-editor-surface">
            <CodeMirrorEditor
              value={code}
              onChange={onCodeChange}
              jumpToLocation={jumpToLocation}
            />
          </div>
          <DiagnosticsDrawer
            isOpen={drawerOpen}
            activeTab={drawerTab}
            diagnostics={diagnostics}
            rawLog={rawLog}
            preprocessedSource={preprocessedSource}
            onSelectTab={onSelectDrawerTab}
            onClose={onCloseDrawer}
            onSelectDiagnostic={onSelectDiagnostic}
          />
        </div>
      </div>
    </section>
  );
}
