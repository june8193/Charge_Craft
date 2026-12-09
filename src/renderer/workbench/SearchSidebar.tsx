import { useEffect, useMemo, useRef, useState } from 'react';
import {
  searchWorkspaceFiles,
  type SearchableFileInput,
  type WorkspaceSearchMatch,
} from '../../core/editor/WorkspaceSearch';

interface SearchSidebarProps {
  playerFiles: readonly SearchableFileInput[];
  focusRequestSeq: number;
  onSelectMatch: (match: WorkspaceSearchMatch) => void;
}

function formatResultSummary(totalResults: number, fileCount: number): string {
  const resultWord = totalResults === 1 ? 'result' : 'results';
  const fileWord = fileCount === 1 ? 'file' : 'files';
  return `${totalResults} ${resultWord} in ${fileCount} ${fileWord}`;
}

/**
 * Left sidebar Search view for workspace-wide text and regex search across player VFS files.
 */
export function SearchSidebar({
  playerFiles,
  focusRequestSeq,
  onSelectMatch,
}: SearchSidebarProps) {
  const [query, setQuery] = useState('');
  const [isCaseSensitive, setIsCaseSensitive] = useState(false);
  const [isWholeWord, setIsWholeWord] = useState(false);
  const [isRegex, setIsRegex] = useState(false);
  const [collapsedFiles, setCollapsedFiles] = useState<Set<string>>(() => new Set());
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [focusRequestSeq]);

  const result = useMemo(
    () =>
      searchWorkspaceFiles(playerFiles, {
        query,
        isCaseSensitive,
        isWholeWord,
        isRegex,
      }),
    [playerFiles, query, isCaseSensitive, isWholeWord, isRegex],
  );

  const toggleFileCollapsed = (filePath: string) => {
    setCollapsedFiles((prev) => {
      const next = new Set(prev);
      if (next.has(filePath)) {
        next.delete(filePath);
      } else {
        next.add(filePath);
      }
      return next;
    });
  };

  return (
    <div className="cc-docked-sidebar-pane cc-search-sidebar" data-testid="search-sidebar">
      <div className="cc-docked-sidebar-header">
        <span className="cc-docked-sidebar-title">SEARCH</span>
      </div>

      <div className="cc-search-controls">
        <div className="cc-search-input-row">
          <input
            ref={inputRef}
            type="text"
            className={`cc-search-input ${result.error ? 'has-error' : ''}`}
            data-testid="workspace-search-input"
            placeholder="Search"
            aria-label="Search in workspace"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="cc-search-toggles" role="group" aria-label="Search options">
            <button
              type="button"
              className={`cc-search-toggle-btn ${isCaseSensitive ? 'is-active' : ''}`}
              data-testid="search-toggle-case"
              aria-label="Match Case"
              aria-pressed={isCaseSensitive}
              title="Match Case (Aa)"
              onClick={() => setIsCaseSensitive((prev) => !prev)}
            >
              Aa
            </button>
            <button
              type="button"
              className={`cc-search-toggle-btn ${isWholeWord ? 'is-active' : ''}`}
              data-testid="search-toggle-word"
              aria-label="Match Whole Word"
              aria-pressed={isWholeWord}
              title="Match Whole Word (\b)"
              onClick={() => setIsWholeWord((prev) => !prev)}
            >
              \b
            </button>
            <button
              type="button"
              className={`cc-search-toggle-btn ${isRegex ? 'is-active' : ''}`}
              data-testid="search-toggle-regex"
              aria-label="Use Regular Expression"
              aria-pressed={isRegex}
              title="Use Regular Expression (.*)"
              onClick={() => setIsRegex((prev) => !prev)}
            >
              .*
            </button>
          </div>
        </div>

        {result.error && (
          <div
            className="cc-search-error"
            data-testid="workspace-search-error"
            role="alert"
          >
            {result.error}
          </div>
        )}

        {query.length > 0 && !result.error && (
          <div className="cc-search-summary" data-testid="workspace-search-summary">
            <span>{formatResultSummary(result.totalResults, result.fileCount)}</span>
            {result.truncated && (
              <span className="cc-search-truncated" data-testid="workspace-search-truncated">
                {' '}
                (capped)
              </span>
            )}
          </div>
        )}
      </div>

      <div className="cc-search-results" data-testid="workspace-search-results">
        {result.groups.map((group) => {
          const isCollapsed = collapsedFiles.has(group.file);
          return (
            <div key={group.file} className="cc-search-file-group">
              <button
                type="button"
                className="cc-search-file-header"
                data-testid={`search-file-header-${group.file}`}
                aria-expanded={!isCollapsed}
                onClick={() => toggleFileCollapsed(group.file)}
              >
                <span className="cc-search-chevron" aria-hidden="true">
                  {isCollapsed ? '▸' : '▾'}
                </span>
                <span className="cc-search-file-path">{group.file}</span>
                <span className="cc-search-file-count">{group.matches.length}</span>
              </button>

              {!isCollapsed &&
                group.matches.map((match) => {
                  const before = match.lineText.slice(0, match.matchStart);
                  const matched = match.lineText.slice(match.matchStart, match.matchEnd);
                  const after = match.lineText.slice(match.matchEnd);

                  return (
                    <button
                      key={`${match.file}:${match.line}:${match.column}`}
                      type="button"
                      className="cc-search-match-row"
                      data-testid="search-match-row"
                      onClick={() => onSelectMatch(match)}
                    >
                      <span className="cc-search-line-num">{match.line}</span>
                      <span className="cc-search-code-preview">
                        {before}
                        <mark className="cc-search-match">{matched}</mark>
                        {after}
                      </span>
                    </button>
                  );
                })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
