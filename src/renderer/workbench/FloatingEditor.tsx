import type { ReactNode } from 'react';
import type { MemoryUsageSummary } from '../../core/build/ElfParser';
import type { FloatingWindowState } from '../../core/persistence/WorkspacePersistence';
import type { SimulationStatus } from '../../core/simulation/SimulationSession';
import { CodeMirrorEditor, type EditorJumpLocation } from './CodeMirrorEditor';
import { useWindowDrag } from './useWindowDrag';

interface FloatingEditorProps {
  windowState: FloatingWindowState;
  peekActive: boolean;
  folderTreeExpanded: boolean;
  activeFilePath: string;
  code: string;
  isBuilding: boolean;
  memoryUsage: MemoryUsageSummary | null;
  hasPreprocessedSource: boolean;
  jumpToLocation: EditorJumpLocation | null;
  simStatus?: SimulationStatus;
  breakpoints?: readonly number[];
  executionLine?: number | null;
  onToggleBreakpoint?: (line: number) => void;
  onContinue?: () => void;
  onStepOver?: () => void;
  onStepInto?: () => void;
  onStepInstruction?: () => void;
  diagnosticsDrawerSlot?: ReactNode;
  onCodeChange: (nextCode: string) => void;
  onBuild: () => void;
  onTogglePreprocessedPreview: () => void;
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
  hasPreprocessedSource,
  jumpToLocation,
  simStatus = 'idle',
  breakpoints = [],
  executionLine = null,
  onToggleBreakpoint,
  onContinue,
  onStepOver,
  onStepInto,
  onStepInstruction,
  diagnosticsDrawerSlot,
  onCodeChange,
  onBuild,
  onTogglePreprocessedPreview,
  onMoveWindow,
  onToggleSnapLeft,
  onMinimize,
  onToggleFolderTree,
  onFocusWindow,
}: FloatingEditorProps) {
  const drag = useWindowDrag(windowState.x, windowState.y, onMoveWindow, onFocusWindow);

  if (!windowState.isOpen || windowState.isMinimized) {
    return null;
  }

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
        onPointerDown={drag.handlePointerDown}
        onPointerMove={drag.handlePointerMove}
        onPointerUp={drag.handlePointerUp}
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
              {hasPreprocessedSource && (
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
          <div className="cc-debug-toolbar" data-testid="debug-toolbar">
            <button
              type="button"
              className="cc-win-btn"
              data-testid="debug-continue-btn"
              disabled={simStatus !== 'paused'}
              onClick={onContinue}
            >
              Continue
            </button>
            <button
              type="button"
              className="cc-win-btn"
              data-testid="debug-step-over-btn"
              disabled={simStatus !== 'paused'}
              onClick={onStepOver}
            >
              Step Over
            </button>
            <button
              type="button"
              className="cc-win-btn"
              data-testid="debug-step-into-btn"
              disabled={simStatus !== 'paused'}
              onClick={onStepInto}
            >
              Step Into
            </button>
            <button
              type="button"
              className="cc-win-btn"
              data-testid="debug-step-inst-btn"
              disabled={simStatus !== 'paused'}
              onClick={onStepInstruction}
            >
              Inst Step (1 cyc)
            </button>
          </div>
          <div className="cc-editor-surface">
            <CodeMirrorEditor
              value={code}
              onChange={onCodeChange}
              jumpToLocation={jumpToLocation}
              breakpoints={breakpoints}
              onToggleBreakpoint={onToggleBreakpoint}
              executionLine={executionLine}
            />
          </div>
          {diagnosticsDrawerSlot}
        </div>
      </div>
    </section>
  );
}
