import { useState } from 'react';
import { NodeViewContent, NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import {
  clampMermaidZoom,
  MERMAID_ZOOM_STEP,
  MermaidDiagramView,
  type DiagramPan,
} from './MermaidDiagramView';

const COMMON_CODE_LANGUAGES: ReadonlyArray<{ value: string; label: string }> = [
  { value: '', label: 'plain text' },
  { value: 'mermaid', label: 'mermaid' },
  { value: 'c', label: 'c' },
  { value: 'cpp', label: 'cpp' },
  { value: 'bash', label: 'bash' },
  { value: 'json', label: 'json' },
  { value: 'markdown', label: 'markdown' },
  { value: 'typescript', label: 'typescript' },
  { value: 'javascript', label: 'javascript' },
  { value: 'python', label: 'python' },
];

export function MarkdownCodeBlockNodeView({
  node,
  updateAttributes,
  editor,
}: NodeViewProps) {
  const rawLanguage = typeof node.attrs.language === 'string' ? node.attrs.language : '';
  const normalizedLanguage = rawLanguage.trim().toLowerCase();
  const isMermaid = normalizedLanguage === 'mermaid';
  const isEditable = editor.isEditable;

  const [isCodeOpen, setIsCodeOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<DiagramPan>({ x: 0, y: 0 });

  const hasCustomLanguage =
    rawLanguage !== '' &&
    !COMMON_CODE_LANGUAGES.some((item) => item.value === normalizedLanguage);

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  return (
    <NodeViewWrapper
      className={`cc-codeblock-node ${isMermaid ? 'is-mermaid' : ''}`}
      data-testid={isMermaid ? 'mermaid-codeblock' : 'markdown-codeblock'}
      data-language={normalizedLanguage || 'plain'}
    >
      <div className="cc-codeblock-header" contentEditable={false}>
        <div className="cc-codeblock-header-left">
          <select
            className="cc-codeblock-lang-select"
            aria-label="코드 블록 언어"
            value={hasCustomLanguage ? rawLanguage : normalizedLanguage}
            disabled={!isEditable}
            onMouseDown={(e) => e.stopPropagation()}
            onChange={(e) => {
              updateAttributes({ language: e.target.value || null });
            }}
          >
            {COMMON_CODE_LANGUAGES.map((lang) => (
              <option key={lang.value || 'plain'} value={lang.value}>
                {lang.label}
              </option>
            ))}
            {hasCustomLanguage && <option value={rawLanguage}>{rawLanguage}</option>}
          </select>
        </div>

        {isMermaid && (
          <div className="cc-codeblock-header-actions">
            <button
              type="button"
              className={`cc-codeblock-btn ${isCodeOpen ? 'is-active' : ''}`}
              data-testid="mermaid-toggle-code"
              aria-expanded={isCodeOpen}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setIsCodeOpen((prev) => !prev)}
            >
              {isCodeOpen ? '코드 숨기기' : '코드 편집'}
            </button>

            <div className="cc-mermaid-zoom-group" role="group" aria-label="다이어그램 줌 컨트롤">
              <button
                type="button"
                className="cc-codeblock-btn"
                data-testid="mermaid-zoom-out"
                aria-label="축소"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setZoom((prev) => clampMermaidZoom(prev - MERMAID_ZOOM_STEP))}
              >
                -
              </button>
              <button
                type="button"
                className="cc-codeblock-btn cc-mermaid-zoom-reset"
                data-testid="mermaid-zoom-reset"
                aria-label="뷰 리셋 (100%)"
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleResetView}
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                className="cc-codeblock-btn"
                data-testid="mermaid-zoom-in"
                aria-label="확대"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setZoom((prev) => clampMermaidZoom(prev + MERMAID_ZOOM_STEP))}
              >
                +
              </button>
            </div>
          </div>
        )}
      </div>

      <pre
        className="cc-codeblock-source"
        data-testid="codeblock-source"
        hidden={isMermaid && !isCodeOpen}
      >
        <NodeViewContent<'code'> as="code" />
      </pre>

      {isMermaid && (
        <MermaidDiagramView
          code={node.textContent}
          zoom={zoom}
          pan={pan}
          onZoomChange={setZoom}
          onPanChange={setPan}
        />
      )}
    </NodeViewWrapper>
  );
}
