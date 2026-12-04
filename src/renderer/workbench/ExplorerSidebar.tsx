import { useMemo, useState } from 'react';
import {
  buildExplorerTree,
  collectFolderPaths,
  flattenExplorerTree,
  type FlatExplorerRow,
} from './explorerTreeModel';

interface ExplorerSidebarProps {
  filePaths: readonly string[];
  activeFilePath: string;
  buildStage4Active?: boolean;
  onSelectFile: (path: string) => void;
  onCreateFile: (path: string) => string | null;
  onRenameFile: (oldPath: string, newPath: string) => string | null;
  onDeleteFile: (path: string) => void;
}

function FolderSvgIcon({ isOpen }: { isOpen: boolean }) {
  return (
    <svg
      className={`cc-tree-icon cc-tree-icon-folder ${isOpen ? 'is-open' : ''}`}
      viewBox="0 0 16 16"
      width="15"
      height="15"
      aria-hidden="true"
    >
      {isOpen ? (
        <path
          fill="currentColor"
          d="M1.5 3A1.5 1.5 0 0 1 3 1.5h3.17a1.5 1.5 0 0 1 1.06.44l.83.83c.14.14.33.23.53.23H13A1.5 1.5 0 0 1 14.5 4.5V6h-11a1.5 1.5 0 0 0-1.45 1.11L1.5 9.2V3Zm1.25 4.5h11.5a.75.75 0 0 1 .72.95l-1.35 4.8A1.5 1.5 0 0 1 12.18 14H2.75a1.25 1.25 0 0 1-1.2-1.59l1.2-4.2A.75.75 0 0 1 2.75 7.5Z"
        />
      ) : (
        <path
          fill="currentColor"
          d="M1.5 3A1.5 1.5 0 0 1 3 1.5h3.17a1.5 1.5 0 0 1 1.06.44l.83.83c.14.14.33.23.53.23H13A1.5 1.5 0 0 1 14.5 4.5v8A1.5 1.5 0 0 1 13 14H3a1.5 1.5 0 0 1-1.5-1.5V3Z"
        />
      )}
    </svg>
  );
}

const FILE_BADGE_BY_VARIANT: Record<string, { x: string; label: string }> = {
  'c-source': { x: '5.3', label: 'C' },
  header: { x: '5.2', label: 'H' },
  makefile: { x: '4.8', label: 'M' },
};

function FileTypeSvgIcon({ fileName }: { fileName: string }) {
  const lower = fileName.toLowerCase();
  const variant = lower === 'makefile'
    ? 'makefile'
    : lower.endsWith('.h')
      ? 'header'
      : lower.endsWith('.c')
        ? 'c-source'
        : 'generic';
  const badge = FILE_BADGE_BY_VARIANT[variant];

  return (
    <svg
      className={`cc-tree-icon cc-tree-icon-${variant}`}
      viewBox="0 0 16 16"
      width="15"
      height="15"
      aria-hidden="true"
    >
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        d="M3.5 1.75h5.75L12.5 5v9.25h-9V1.75Z"
      />
      <path fill="none" stroke="currentColor" strokeWidth="1.2" d="M9 1.75V5.25h3.5" />
      {badge && (
        <text x={badge.x} y="12.2" fontSize="6.5" fontWeight="700" fill="currentColor">
          {badge.label}
        </text>
      )}
    </svg>
  );
}

function ToolbarSvgIcon({ kind }: { kind: 'new-file' | 'new-folder' | 'collapse-all' }) {
  if (kind === 'new-file') {
    return (
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth="1.25"
          d="M3.5 2h5.5L12 5v9H3.5V2Zm5.5 0v3h3M6.5 9.5h3M8 8v3"
        />
      </svg>
    );
  }
  if (kind === 'new-folder') {
    return (
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth="1.25"
          d="M2 3.5h4.2l1.2 1.3H14v8.2H2V3.5Zm4.5 5.3h3M8 7.3v3"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
        d="M3 4.5h10M5.5 7.5 8 5.2l2.5 2.3M3 11.5h10M5.5 8.5 8 10.8l2.5-2.3"
      />
    </svg>
  );
}

function InlinePathForm({
  ariaLabel,
  placeholder,
  submitLabel,
  value,
  onChange,
  onConfirm,
  onCancel,
}: {
  ariaLabel: string;
  placeholder?: string;
  submitLabel: string;
  value: string;
  onChange: (next: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="cc-tree-inline-form">
      <input
        type="text"
        className="cc-tree-input"
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onConfirm();
          if (e.key === 'Escape') onCancel();
        }}
        autoFocus
      />
      <button type="button" className="cc-tree-mini-btn" onClick={onConfirm}>
        {submitLabel}
      </button>
    </div>
  );
}

function normalizeNewFolderPath(rawPath: string): { ok: true; path: string } | { ok: false; error: string } {
  const cleaned = rawPath
    .trim()
    .replace(/\\/g, '/')
    .replace(/\/+$/g, '');
  if (!cleaned) {
    return { ok: false, error: '폴더 경로를 입력하세요.' };
  }
  if (!cleaned.startsWith('src/') && !cleaned.startsWith('include/')) {
    return { ok: false, error: '폴더는 src/ 또는 include/ 하위에만 생성할 수 있습니다.' };
  }
  if (cleaned.split('/').some((seg) => seg.length === 0 || seg === '.' || seg === '..')) {
    return { ok: false, error: '유효하지 않은 폴더 경로입니다.' };
  }
  return { ok: true, path: cleaned };
}

export function ExplorerSidebar({
  filePaths,
  activeFilePath,
  buildStage4Active = false,
  onSelectFile,
  onCreateFile,
  onRenameFile,
  onDeleteFile,
}: ExplorerSidebarProps) {
  const [isWorkspaceExpanded, setIsWorkspaceExpanded] = useState(true);
  const [collapsedFolders, setCollapsedFolders] = useState<Set<string>>(() => new Set());
  const [emptyFolders, setEmptyFolders] = useState<string[]>([]);

  const [creatingFile, setCreatingFile] = useState(false);
  const [newFilePath, setNewFilePath] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderPath, setNewFolderPath] = useState('');
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [treeError, setTreeError] = useState<string | null>(null);

  const showLockedMakefile = !buildStage4Active && !filePaths.includes('Makefile');

  const tree = useMemo(
    () => buildExplorerTree(filePaths, emptyFolders, { showLockedMakefile }),
    [filePaths, emptyFolders, showLockedMakefile],
  );

  const visibleRows = useMemo(
    () => flattenExplorerTree(tree, collapsedFolders),
    [tree, collapsedFolders],
  );

  const toggleFolder = (folderPath: string) => {
    setCollapsedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderPath)) {
        next.delete(folderPath);
      } else {
        next.add(folderPath);
      }
      return next;
    });
  };

  const handleCollapseAll = () => {
    setCollapsedFolders(new Set(collectFolderPaths(tree)));
  };

  const toggleCreateMode = (mode: 'file' | 'folder') => {
    setIsWorkspaceExpanded(true);
    setTreeError(null);
    if (mode === 'file') {
      setCreatingFolder(false);
      setCreatingFile((prev) => !prev);
      return;
    }
    setCreatingFile(false);
    setCreatingFolder((prev) => !prev);
  };

  const handleConfirmCreateFile = () => {
    const err = onCreateFile(newFilePath);
    if (err) {
      setTreeError(err);
      return;
    }
    setTreeError(null);
    setNewFilePath('');
    setCreatingFile(false);
  };

  const handleConfirmCreateFolder = () => {
    const check = normalizeNewFolderPath(newFolderPath);
    if (!check.ok) {
      setTreeError(check.error);
      return;
    }
    setEmptyFolders((prev) => (prev.includes(check.path) ? prev : [...prev, check.path]));
    setCollapsedFolders((prev) => {
      const next = new Set(prev);
      next.delete(check.path);
      return next;
    });
    setTreeError(null);
    setNewFolderPath('');
    setCreatingFolder(false);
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

  const renderIndentGuides = (depth: number) => {
    if (depth <= 0) return null;
    return (
      <span className="cc-tree-indent-guides" aria-hidden="true">
        {Array.from({ length: depth }, (_, i) => (
          <span
            key={i}
            className="cc-tree-indent-guide"
            style={{ left: `${11 + i * 14}px` }}
          />
        ))}
      </span>
    );
  };

  const renderTreeRow = (row: FlatExplorerRow) => {
    const rowIndentStyle = { paddingLeft: `${8 + row.depth * 14}px` };

    if (row.kind === 'folder') {
      return (
        <div
          key={row.id}
          role="treeitem"
          aria-expanded={row.isExpanded}
          data-explorer-path={row.path}
          className="cc-tree-item cc-tree-folder-row"
        >
          {renderIndentGuides(row.depth)}
          <button
            type="button"
            className="cc-tree-row-btn cc-tree-folder-btn"
            style={rowIndentStyle}
            data-testid={`explorer-folder-${row.path}`}
            onClick={() => toggleFolder(row.path)}
          >
            <span className="cc-tree-chevron" aria-hidden="true">
              {row.isExpanded ? '▾' : '▸'}
            </span>
            <FolderSvgIcon isOpen={row.isExpanded} />
            <span className="cc-tree-label">{row.name}</span>
          </button>
        </div>
      );
    }

    if (row.kind === 'locked') {
      return (
        <div
          key={row.id}
          role="treeitem"
          data-explorer-path={row.path}
          className="cc-tree-item cc-tree-locked-item"
          style={rowIndentStyle}
          title={`${row.unlockHint ?? ''} 시 해금됩니다`}
        >
          {renderIndentGuides(row.depth)}
          <span className="cc-tree-locked-label">🔒 {row.name}</span>
          <span className="cc-lock-hint">{row.unlockHint}</span>
        </div>
      );
    }

    if (renamingPath === row.path) {
      return (
        <div key={row.id} role="treeitem" data-explorer-path={row.path} className="cc-tree-item">
          <InlinePathForm
            ariaLabel="Rename file path"
            submitLabel="OK"
            value={renameValue}
            onChange={setRenameValue}
            onConfirm={handleConfirmRename}
            onCancel={() => {
              setRenamingPath(null);
              setTreeError(null);
            }}
          />
        </div>
      );
    }

    const isActive = activeFilePath === row.path;

    return (
      <div
        key={row.id}
        role="treeitem"
        aria-selected={isActive}
        data-explorer-path={row.path}
        className={`cc-tree-item cc-tree-file-row ${isActive ? 'is-active' : ''}`}
      >
        {renderIndentGuides(row.depth)}
        <button
          type="button"
          className={`cc-tree-row-btn cc-tree-file-btn ${isActive ? 'is-active' : ''}`}
          style={rowIndentStyle}
          data-testid={`explorer-file-${row.path}`}
          title={row.path}
          onClick={() => onSelectFile(row.path)}
        >
          <span className="cc-tree-chevron-spacer" aria-hidden="true" />
          <FileTypeSvgIcon fileName={row.name} />
          <span className="cc-tree-label">{row.name}</span>
        </button>
        {!row.isProtected && (
          <span className="cc-tree-row-actions">
            <button
              type="button"
              className="cc-tree-icon-btn"
              title={`Rename ${row.path}`}
              aria-label={`Rename ${row.path}`}
              onClick={() => {
                setRenamingPath(row.path);
                setRenameValue(row.path);
                setTreeError(null);
              }}
            >
              ✎
            </button>
            <button
              type="button"
              className="cc-tree-icon-btn"
              title={`Delete ${row.path}`}
              aria-label={`Delete ${row.path}`}
              onClick={() => onDeleteFile(row.path)}
            >
              🗑
            </button>
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="cc-docked-sidebar-pane" data-testid="explorer-sidebar">
      <div className="cc-docked-sidebar-header">
        <span className="cc-docked-sidebar-title">EXPLORER</span>
      </div>

      <div className="cc-explorer-section">
        <div className="cc-explorer-section-header" data-testid="explorer-section-header">
          <button
            type="button"
            className="cc-explorer-section-toggle"
            data-testid="explorer-section-toggle"
            aria-expanded={isWorkspaceExpanded}
            onClick={() => setIsWorkspaceExpanded((prev) => !prev)}
          >
            <span className="cc-tree-chevron" aria-hidden="true">
              {isWorkspaceExpanded ? '▾' : '▸'}
            </span>
            <span className="cc-explorer-section-title">CHARGE_CRAFT</span>
          </button>

          <div className="cc-explorer-toolbar" role="toolbar" aria-label="Explorer Actions">
            <button
              type="button"
              className="cc-explorer-toolbar-btn"
              data-testid="explorer-new-file-btn"
              aria-label="New File"
              title="New File"
              onClick={() => toggleCreateMode('file')}
            >
              <ToolbarSvgIcon kind="new-file" />
            </button>
            <button
              type="button"
              className="cc-explorer-toolbar-btn"
              data-testid="explorer-new-folder-btn"
              aria-label="New Folder"
              title="New Folder"
              onClick={() => toggleCreateMode('folder')}
            >
              <ToolbarSvgIcon kind="new-folder" />
            </button>
            <button
              type="button"
              className="cc-explorer-toolbar-btn"
              data-testid="explorer-collapse-all-btn"
              aria-label="Collapse All"
              title="Collapse All"
              onClick={handleCollapseAll}
            >
              <ToolbarSvgIcon kind="collapse-all" />
            </button>
          </div>
        </div>

        {isWorkspaceExpanded && (
          <div className="cc-docked-sidebar-body cc-explorer-body">
            {creatingFile && (
              <InlinePathForm
                ariaLabel="New file path"
                placeholder="src/foo.c or include/foo.h"
                submitLabel="Add"
                value={newFilePath}
                onChange={setNewFilePath}
                onConfirm={handleConfirmCreateFile}
                onCancel={() => {
                  setCreatingFile(false);
                  setTreeError(null);
                }}
              />
            )}

            {creatingFolder && (
              <InlinePathForm
                ariaLabel="New folder path"
                placeholder="src/drivers or include/hal"
                submitLabel="Add Folder"
                value={newFolderPath}
                onChange={setNewFolderPath}
                onConfirm={handleConfirmCreateFolder}
                onCancel={() => {
                  setCreatingFolder(false);
                  setTreeError(null);
                }}
              />
            )}

            {treeError && <div className="cc-tree-error">{treeError}</div>}

            <div className="cc-explorer-tree" role="tree" aria-label="CHARGE_CRAFT files">
              {visibleRows.map(renderTreeRow)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
