import { useCallback, useEffect, useRef, useState } from 'react';
import { CodeMirrorEditor, type EditorJumpLocation } from './CodeMirrorEditor';
import { useExternalMarkdownSync } from './useExternalMarkdownSync';
import { WysiwygMarkdownEditor } from './WysiwygMarkdownEditor';

export type MarkdownEditorMode = 'wysiwyg' | 'raw';

export function isMarkdownFilePath(filePath: string): boolean {
  return filePath.trim().toLowerCase().endsWith('.md');
}

export interface MarkdownFileEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  filePath?: string;
  readOnly?: boolean;
  jumpToLocation?: EditorJumpLocation | null;
  onJumpHandled?: (seq: number) => void;
}

const MODE_OPTIONS: ReadonlyArray<{ mode: MarkdownEditorMode; label: string }> = [
  { mode: 'wysiwyg', label: '위지윅' },
  { mode: 'raw', label: 'Raw' },
];

export function MarkdownFileEditor({
  value,
  onChange,
  filePath,
  readOnly = false,
  jumpToLocation = null,
  onJumpHandled,
}: MarkdownFileEditorProps) {
  const [mode, setMode] = useState<MarkdownEditorMode>('wysiwyg');
  const [currentMarkdown, setCurrentMarkdown] = useState(value);
  const [pendingJump, setPendingJump] = useState<EditorJumpLocation | null>(null);
  const lastJumpSeqRef = useRef<number | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onJumpHandledRef = useRef(onJumpHandled);
  onJumpHandledRef.current = onJumpHandled;

  const { recordLocalChange } = useExternalMarkdownSync(value, filePath, setCurrentMarkdown);

  useEffect(() => {
    if (!jumpToLocation) {
      return;
    }
    if (jumpToLocation.filePath && filePath && jumpToLocation.filePath !== filePath) {
      return;
    }
    if (lastJumpSeqRef.current === jumpToLocation.seq) {
      return;
    }
    lastJumpSeqRef.current = jumpToLocation.seq;
    setMode('raw');
    setPendingJump(jumpToLocation);
  }, [filePath, jumpToLocation]);

  const handleRawJumpHandled = useCallback((seq: number) => {
    setPendingJump((prev) => (prev?.seq === seq ? null : prev));
    onJumpHandledRef.current?.(seq);
  }, []);

  const handleContentChange = useCallback(
    (nextMarkdown: string) => {
      if (!recordLocalChange(nextMarkdown)) {
        return;
      }
      setCurrentMarkdown(nextMarkdown);
      onChangeRef.current(nextMarkdown);
    },
    [recordLocalChange],
  );

  return (
    <div
      className="cc-markdown-editor"
      data-testid="markdown-file-editor"
      data-editor-mode={mode}
      data-readonly={readOnly ? 'true' : undefined}
    >
      <div className="cc-markdown-mode-bar" data-testid="markdown-mode-bar">
        <div
          className="cc-markdown-mode-switcher"
          role="group"
          aria-label="마크다운 에디터 모드 전환"
        >
          {MODE_OPTIONS.map((option) => {
            const isActive = mode === option.mode;
            return (
              <button
                key={option.mode}
                type="button"
                className={`cc-markdown-mode-btn ${isActive ? 'is-active' : ''}`}
                data-testid={`markdown-mode-${option.mode}`}
                aria-pressed={isActive}
                onClick={() => setMode(option.mode)}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {mode === 'wysiwyg' ? (
        <WysiwygMarkdownEditor
          value={currentMarkdown}
          onChange={handleContentChange}
          filePath={filePath}
          readOnly={readOnly}
        />
      ) : (
        <CodeMirrorEditor
          value={currentMarkdown}
          onChange={handleContentChange}
          filePath={filePath}
          languageMode="markdown"
          readOnly={readOnly}
          jumpToLocation={pendingJump}
          onJumpHandled={handleRawJumpHandled}
        />
      )}
    </div>
  );
}
