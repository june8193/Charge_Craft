import type { FloatingWindowState } from '../../core/persistence/WorkspacePersistence';
import { CodeMirrorEditor } from './CodeMirrorEditor';
import { useWindowDrag } from './useWindowDrag';

interface FloatingSecondaryEditorProps {
  windowState: FloatingWindowState;
  peekActive: boolean;
  filePaths: readonly string[];
  activeFilePath: string;
  code: string;
  onSelectFile: (path: string) => void;
  onCodeChange: (nextCode: string) => void;
  onOpenManualSection?: (manualSectionId: string) => void;
  onMoveWindow: (nextX: number, nextY: number) => void;
  onMinimize: () => void;
  onClose: () => void;
  onFocusWindow: () => void;
}

export function FloatingSecondaryEditor({
  windowState,
  peekActive,
  filePaths,
  activeFilePath,
  code,
  onSelectFile,
  onCodeChange,
  onOpenManualSection,
  onMoveWindow,
  onMinimize,
  onClose,
  onFocusWindow,
}: FloatingSecondaryEditorProps) {
  const drag = useWindowDrag(windowState.x, windowState.y, onMoveWindow, onFocusWindow);

  if (!windowState.isOpen || windowState.isMinimized) {
    return null;
  }

  return (
    <section
      className={`cc-floating-window ${peekActive ? 'is-peek' : ''}`}
      data-testid="floating-secondary-editor"
      data-peek={String(peekActive)}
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
        <div className="cc-window-title">Secondary Editor — {activeFilePath}</div>
        <div className="cc-window-actions">
          <button
            type="button"
            className="cc-win-btn"
            aria-label="Minimize Secondary Editor"
            title="최소화"
            onClick={onMinimize}
          >
            _
          </button>
          <button
            type="button"
            className="cc-win-btn"
            aria-label="Close Secondary Editor"
            title="닫기"
            onClick={onClose}
          >
            ×
          </button>
        </div>
      </header>

      <div className="cc-editor-main" style={{ height: 'calc(100% - 36px)' }}>
        <div className="cc-tab-bar">
          <select
            className="cc-secondary-file-select"
            data-testid="secondary-file-select"
            aria-label="Secondary Editor File"
            value={activeFilePath}
            onChange={(e) => onSelectFile(e.target.value)}
          >
            {filePaths.map((path) => (
              <option key={path} value={path}>
                {path}
              </option>
            ))}
          </select>
        </div>
        <div className="cc-editor-surface">
          <CodeMirrorEditor
            value={code}
            onChange={onCodeChange}
            jumpToLocation={null}
            onOpenManualSection={onOpenManualSection}
          />
        </div>
      </div>
    </section>
  );
}
