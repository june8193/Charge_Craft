import type { FloatingWindowState } from '../../core/persistence/WorkspacePersistence';
import { CodeMirrorEditor } from './CodeMirrorEditor';
import { FloatingWindowFrame, type FloatingWindowControlProps } from './FloatingWindowFrame';

interface FloatingSecondaryEditorProps extends FloatingWindowControlProps {
  windowState: FloatingWindowState;
  peekActive: boolean;
  filePaths: readonly string[];
  activeFilePath: string;
  code: string;
  onSelectFile: (path: string) => void;
  onCodeChange: (nextCode: string) => void;
  onOpenManualSection?: (manualSectionId: string) => void;
  onClose: () => void;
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
  onResizeWindow,
  onMinimize,
  onToggleMaximize,
  onClose,
  onFocusWindow,
  onSnapWindow,
  onSnapPreviewChange,
}: FloatingSecondaryEditorProps) {
  return (
    <FloatingWindowFrame
      windowState={windowState}
      title={`Secondary Editor — ${activeFilePath}`}
      windowLabel="Secondary Editor"
      testId="floating-secondary-editor"
      peekActive={peekActive}
      onMoveWindow={onMoveWindow}
      onResizeWindow={onResizeWindow}
      onMinimize={onMinimize}
      onToggleMaximize={onToggleMaximize}
      onClose={onClose}
      onFocusWindow={onFocusWindow}
      onSnapWindow={onSnapWindow}
      onSnapPreviewChange={onSnapPreviewChange}
    >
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
    </FloatingWindowFrame>
  );
}
