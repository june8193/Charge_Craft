import { useState, type ReactNode } from 'react';
import type { MemoryUsageSummary } from '../../core/build/ElfParser';
import type { FloatingWindowState } from '../../core/persistence/WorkspacePersistence';
import type { SimulationStatus } from '../../core/simulation/SimulationSession';
import { CodeMirrorEditor, type EditorJumpLocation } from './CodeMirrorEditor';
import { useWindowDrag } from './useWindowDrag';

interface FloatingEditorProps {
  windowState: FloatingWindowState;
  peekActive: boolean;
  folderTreeExpanded: boolean;
  filePaths: readonly string[];
  activeFilePath: string;
  code: string;
  isBuilding: boolean;
  buildStage4Active?: boolean;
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
  onOpenManualSection?: (manualSectionId: string) => void;
  diagnosticsDrawerSlot?: ReactNode;
  onSelectFile: (path: string) => void;
  onCreateFile: (path: string) => string | null;
  onRenameFile: (oldPath: string, newPath: string) => string | null;
  onDeleteFile: (path: string) => void;
  onTearOff: (path: string) => void;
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
  { label: '🔒 Makefile', unlockHint: 'Ch 4 해금' },
] as const;

export function FloatingEditor({
  windowState,
  peekActive,
  folderTreeExpanded,
  filePaths,
  activeFilePath,
  code,
  isBuilding,
  buildStage4Active = false,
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
  onOpenManualSection,
  diagnosticsDrawerSlot,
  onSelectFile,
  onCreateFile,
  onRenameFile,
  onDeleteFile,
  onTearOff,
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
  const [creatingFile, setCreatingFile] = useState(false);
  const [newFilePath, setNewFilePath] = useState('');
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [treeError, setTreeError] = useState<string | null>(null);

  if (!windowState.isOpen || windowState.isMinimized) {
    return null;
  }

  const rootFiles = filePaths.filter((p) => !p.includes('/'));
  const srcFiles = filePaths.filter((p) => p.startsWith('src/'));
  const includeFiles = filePaths.filter((p) => p.startsWith('include/'));
  const showLockedMakefile = !buildStage4Active && !filePaths.includes('Makefile');

  const handleConfirmCreate = () => {
    const err = onCreateFile(newFilePath);
    if (err) {
      setTreeError(err);
      return;
    }
    setTreeError(null);
    setNewFilePath('');
    setCreatingFile(false);
  };

  const handleConfirmRename = () => {
    if (!renamingPath) return;
    const err = onRenameFile(renamingPath, renameValue);
    if (err) {
      setTreeError(err);
      return;
    }
    setTreeError(null);
    setRenamingPath(null);
    setRenameValue('');
  };

  const renderFileRow = (path: string, allowMutate = true) => {
    const isRenaming = renamingPath === path;
    if (isRenaming) {
      return (
        <div key={path} className="cc-tree-inline-form">
          <input
            type="text"
            className="cc-tree-input"
            data-testid="rename-file-input"
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
          />
          <button
            type="button"
            className="cc-win-btn"
            data-testid="rename-file-confirm"
            onClick={handleConfirmRename}
          >
            OK
          </button>
          <button
            type="button"
            className="cc-win-btn"
            onClick={() => {
              setRenamingPath(null);
              setTreeError(null);
            }}
          >
            ×
          </button>
        </div>
      );
    }

    return (
      <div key={path} className="cc-tree-file-row">
        <button
          type="button"
          className={`cc-tree-file ${activeFilePath === path ? 'is-active' : ''}`}
          data-testid={`tree-file-${path}`}
          onClick={() => onSelectFile(path)}
        >
          {path}
        </button>
        {allowMutate && (
          <button
            type="button"
            className="cc-tree-action-btn"
            data-testid={`rename-file-${path}`}
            aria-label={`Rename ${path}`}
            title="이름 변경"
            onClick={() => {
              setRenamingPath(path);
              setRenameValue(path);
              setTreeError(null);
            }}
          >
            ✎
          </button>
        )}
        {allowMutate && filePaths.length > 1 && (
          <button
            type="button"
            className="cc-tree-action-btn"
            data-testid={`delete-file-${path}`}
            aria-label={`Delete ${path}`}
            title="삭제"
            onClick={() => {
              setTreeError(null);
              onDeleteFile(path);
            }}
          >
            🗑
          </button>
        )}
      </div>
    );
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
              {rootFiles.map((path) => renderFileRow(path, path !== 'Makefile'))}
              <div className="cc-tree-folder">▾ src/</div>
              {srcFiles.map((path) => renderFileRow(path))}
              <div className="cc-tree-folder">▾ include/</div>
              {includeFiles.map((path) => renderFileRow(path))}

              <button
                type="button"
                className="cc-tree-new-btn"
                data-testid="new-file-btn"
                onClick={() => {
                  setCreatingFile((prev) => !prev);
                  setTreeError(null);
                }}
              >
                + New File
              </button>

              {creatingFile && (
                <div className="cc-tree-inline-form" data-testid="new-file-form">
                  <input
                    type="text"
                    className="cc-tree-input"
                    data-testid="new-file-input"
                    placeholder="src/hal.c or include/hal.h"
                    value={newFilePath}
                    onChange={(e) => setNewFilePath(e.target.value)}
                  />
                  <button
                    type="button"
                    className="cc-win-btn"
                    data-testid="new-file-confirm"
                    onClick={handleConfirmCreate}
                  >
                    Create
                  </button>
                </div>
              )}

              {treeError && (
                <div className="cc-tree-error" data-testid="file-tree-error" role="alert">
                  {treeError}
                </div>
              )}

              {showLockedMakefile && (
                <>
                  <div className="cc-tree-divider" />
                  {LOCKED_WORKSPACE_SLOTS.map((slot) => (
                    <div
                      key={slot.label}
                      className="cc-tree-locked"
                      title={`Ch 3 (3-1) 해금`}
                    >
                      <span>{slot.label}</span>
                      <span className="cc-lock-badge">{slot.unlockHint}</span>
                    </div>
                  ))}
                </>
              )}
            </div>
          )}
        </aside>

        <div className="cc-editor-main">
          <div className="cc-tab-bar">
            <div className="cc-tab is-active">{activeFilePath}</div>
            <div className="cc-tab-actions">
              <button
                type="button"
                className="cc-win-btn"
                data-testid="tear-off-editor-btn"
                aria-label="Tear off editor"
                title="보조 에디터로 분리 (Tear-off)"
                onClick={() => onTearOff(activeFilePath)}
              >
                Tear-off
              </button>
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
              isMakefile={activeFilePath === 'Makefile'}
              jumpToLocation={jumpToLocation}
              breakpoints={breakpoints}
              onToggleBreakpoint={onToggleBreakpoint}
              executionLine={executionLine}
              onOpenManualSection={onOpenManualSection}
            />
          </div>
          {diagnosticsDrawerSlot}
        </div>
      </div>
    </section>
  );
}
