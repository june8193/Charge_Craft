import { useEffect, useState } from 'react';
import type {
  FindReferencesResult,
  ReferenceRole,
  SymbolReference,
} from '../../core/editor/FindReferences';

interface ReferencesPeekOverlayProps {
  result: FindReferencesResult;
  onSelectReference: (ref: SymbolReference) => void;
  onClose: () => void;
}

const ROLE_BADGE_MAP: Record<ReferenceRole, { label: string; className: string }> = {
  definition: { label: 'def', className: 'is-def' },
  declaration: { label: 'decl', className: 'is-decl' },
  reference: { label: 'ref', className: 'is-ref' },
};

/**
 * In-editor Peek overlay displaying grouped symbol references with role badges,
 * highlighted code previews, and keyboard (`↑`/`↓`/`Enter`/`Esc`) navigation.
 */
export function ReferencesPeekOverlay({
  result,
  onSelectReference,
  onClose,
}: ReferencesPeekOverlayProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    setSelectedIndex(0);
  }, [result]);

  useEffect(() => {
    const total = result.references.length;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (total === 0) {
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        setSelectedIndex((prev) => (prev + 1) % total);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        setSelectedIndex((prev) => (prev - 1 + total) % total);
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        const chosen = result.references[selectedIndex] ?? result.references[0];
        if (chosen) {
          onSelectReference(chosen);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [result, selectedIndex, onSelectReference, onClose]);

  let flatCursor = 0;

  return (
    <section
      className="cc-references-peek"
      data-testid="references-peek-overlay"
      role="dialog"
      aria-label={`레퍼런스 Peek: ${result.symbolName}`}
    >
      <header className="cc-peek-header">
        <div className="cc-peek-title-group">
          <span className="cc-peek-title-label">References</span>
          <span className="cc-peek-symbol" data-testid="peek-symbol-name">
            {result.symbolName}
          </span>
          <span className="cc-peek-count" data-testid="peek-total-count">
            {result.totalCount}개의 참조
          </span>
        </div>
        <button
          type="button"
          className="cc-peek-close-btn"
          data-testid="peek-close-btn"
          aria-label="닫기"
          onClick={onClose}
        >
          ×
        </button>
      </header>

      <div className="cc-peek-body" role="listbox" aria-label="레퍼런스 목록">
        {result.groups.map((group) => (
          <div key={group.file} className="cc-peek-file-group">
            <div className="cc-peek-file-header">
              <span className="cc-peek-file-path">{group.file}</span>
              <span className="cc-peek-file-count">{group.items.length}</span>
            </div>
            {group.items.map((item) => {
              const itemIndex = flatCursor;
              flatCursor += 1;
              const isSelected = itemIndex === selectedIndex;
              const badge = ROLE_BADGE_MAP[item.role];
              const before = item.lineText.slice(0, item.matchStart);
              const match = item.lineText.slice(item.matchStart, item.matchEnd);
              const after = item.lineText.slice(item.matchEnd);

              return (
                <button
                  key={`${item.file}:${item.line}:${item.column}:${item.from}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  data-testid={`peek-item-${itemIndex}`}
                  className={`cc-peek-item ${isSelected ? 'is-selected' : ''}`}
                  onMouseEnter={() => setSelectedIndex(itemIndex)}
                  onClick={() => onSelectReference(item)}
                >
                  <span
                    className={`cc-peek-role-badge ${badge.className}`}
                    data-testid={`peek-role-${itemIndex}`}
                  >
                    {badge.label}
                  </span>
                  <span className="cc-peek-line-num">:{item.line}</span>
                  <code className="cc-peek-code-preview">
                    {before}
                    <mark className="cc-peek-match">{match}</mark>
                    {after}
                  </code>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
