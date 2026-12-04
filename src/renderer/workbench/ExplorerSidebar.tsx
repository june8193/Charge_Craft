import { useMemo, useState } from 'react';
import {
  buildExplorerTree,
  collectFolderPaths,
  flattenExplorerTree,
  resolveBasenameRenamePath,
  resolveNewFilePath,
  resolveNewFolderPath,
  resolveTargetFolder,
  type FlatExplorerRow,
} from './explorerTreeModel';

export type RenameFolderResult =
  | {
      ok: true;
      newFolderPath: string;
      emptyFolderRenames: Array<{ oldPath: string; newPath: string }>;
    }
  | { ok: false; error: string };

export type DeleteFolderResult =
  | { ok: true; deletedEmptyFolders: string[] }
  | { ok: false; error: string };

interface ExplorerSidebarProps {
  filePaths: readonly string[];
  activeFilePath: string;
  buildStage4Active?: boolean;
  onSelectFile: (path: string) => void;
  onCreateFile: (path: string) => string | null;
  onRenameFile: (oldPath: string, newPath: string) => string | null;
  onDeleteFile: (path: string) => void;
  onRenameFolder: (
    oldFolderPath: string,
    newFolderName: string,
    emptyFolders: readonly string[],
  ) => RenameFolderResult;
  onDeleteFolder: (folderPath: string, emptyFolders: readonly string[]) => DeleteFolderResult;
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

export function ExplorerSidebar({
  filePaths,
  activeFilePath,
  buildStage4Active = false,
  onSelectFile,
  onCreateFile,
  onRenameFile,
  onDeleteFile,
  onRenameFolder,
  onDeleteFolder,
}: ExplorerSidebarProps) {
  const [isWorkspaceExpanded, setIsWorkspaceExpanded] = useState(true);
  const [collapsedFolders, setCollapsedFolders] = useState<Set<string>>(() => new Set());
  const [emptyFolders, setEmptyFolders] = useState<string[]>([]);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);

  const [creatingMode, setCreatingMode] = useState<'file' | 'folder' | null>(null);
  const [createTargetFolder, setCreateTargetFolder] = useState<string>('src');
  const [newEntryInput, setNewEntryInput] = useState('');
  const [renamingTarget, setRenamingTarget] = useState<{
    kind: 'file' | 'folder';
    path: string;
  } | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [pendingDelete, setPendingDelete] = useState<{
    kind: 'file' | 'folder';
    path: string;
    name: string;
    affectedFileCount: number;
  } | null>(null);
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

  const expandFolderAncestors = (folderPath: string) => {
    const segments = folderPath.split('/');
    setCollapsedFolders((prev) => {
      const next = new Set(prev);
      for (let i = 1; i <= segments.length; i += 1) {
        next.delete(segments.slice(0, i).join('/'));
      }
      return next;
    });
  };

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

  const resetCreateState = () => {
    setTreeError(null);
    setNewEntryInput('');
    setCreatingMode(null);
  };

  const toggleCreateMode = (mode: 'file' | 'folder') => {
    setIsWorkspaceExpanded(true);
    setTreeError(null);
    if (creatingMode === mode) {
      resetCreateState();
      return;
    }
    const targetFolder = resolveTargetFolder(selectedPath, filePaths, emptyFolders);
    setCreateTargetFolder(targetFolder);
    expandFolderAncestors(targetFolder);
    setNewEntryInput('');
    setCreatingMode(mode);
  };

  const handleConfirmCreateFile = () => {
    const resolved = resolveNewFilePath(createTargetFolder, newEntryInput);
    if (!resolved.ok) {
      setTreeError(resolved.error);
      return;
    }
    const err = onCreateFile(resolved.path);
    if (err) {
      setTreeError(err);
      return;
    }
    const lastSlash = resolved.path.lastIndexOf('/');
    if (lastSlash > 0) {
      expandFolderAncestors(resolved.path.slice(0, lastSlash));
    }
    setSelectedPath(resolved.path);
    resetCreateState();
  };

  const handleConfirmCreateFolder = () => {
    const resolved = resolveNewFolderPath(
      createTargetFolder,
      newEntryInput,
      filePaths,
      emptyFolders,
    );
    if (!resolved.ok) {
      setTreeError(resolved.error);
      return;
    }
    setEmptyFolders((prev) => (prev.includes(resolved.path) ? prev : [...prev, resolved.path]));
    expandFolderAncestors(resolved.path);
    setSelectedPath(resolved.path);
    resetCreateState();
  };

  const handleConfirmRename = () => {
    if (!renamingTarget) return;
    if (renamingTarget.kind === 'file') {
      const resolved = resolveBasenameRenamePath(renamingTarget.path, renameValue);
      if (!resolved.ok) {
        setTreeError(resolved.error);
        return;
      }
      const err = onRenameFile(renamingTarget.path, resolved.path);
      if (err) {
        setTreeError(err);
        return;
      }
      setSelectedPath(resolved.path);
      setTreeError(null);
      setRenamingTarget(null);
      setRenameValue('');
      return;
    }

    const result = onRenameFolder(renamingTarget.path, renameValue, emptyFolders);
    if (!result.ok) {
      setTreeError(result.error);
      return;
    }
    const emptyRenameMap = new Map(
      result.emptyFolderRenames.map((r) => [r.oldPath, r.newPath]),
    );
    if (emptyRenameMap.size > 0) {
      setEmptyFolders((prev) => prev.map((f) => emptyRenameMap.get(f) ?? f));
    }
    const oldPrefix = `${renamingTarget.path}/`;
    setCollapsedFolders((prev) => {
      const next = new Set<string>();
      for (const p of prev) {
        if (p === renamingTarget.path || p.startsWith(oldPrefix)) {
          next.add(`${result.newFolderPath}${p.slice(renamingTarget.path.length)}`);
        } else {
          next.add(p);
        }
      }
      return next;
    });
    setSelectedPath(result.newFolderPath);
    setTreeError(null);
    setRenamingTarget(null);
    setRenameValue('');
  };

  const requestDelete = (row: FlatExplorerRow) => {
    if (row.isProtected) return;
    setTreeError(null);
    const affectedFileCount =
      row.kind === 'folder'
        ? filePaths.filter((p) => p.startsWith(`${row.path}/`)).length
        : 1;
    setPendingDelete({
      kind: row.kind === 'folder' ? 'folder' : 'file',
      path: row.path,
      name: row.name,
      affectedFileCount,
    });
  };

  const handleConfirmDelete = () => {
    if (!pendingDelete) return;
    if (pendingDelete.kind === 'file') {
      onDeleteFile(pendingDelete.path);
      if (selectedPath === pendingDelete.path) {
        setSelectedPath(null);
      }
      setPendingDelete(null);
      return;
    }
    const result = onDeleteFolder(pendingDelete.path, emptyFolders);
    if (!result.ok) {
      setTreeError(result.error);
      setPendingDelete(null);
      return;
    }
    const deletedEmptySet = new Set(result.deletedEmptyFolders);
    if (deletedEmptySet.size > 0) {
      setEmptyFolders((prev) => prev.filter((f) => !deletedEmptySet.has(f)));
    }
    const prefix = `${pendingDelete.path}/`;
    if (selectedPath === pendingDelete.path || selectedPath?.startsWith(prefix)) {
      setSelectedPath(null);
    }
    setPendingDelete(null);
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

  const renderInlineCreateRow = (depth: number) => {
    if (!creatingMode) return null;
    const isFile = creatingMode === 'file';
    return (
      <div
        key={`__inline_create__:${createTargetFolder}`}
        className="cc-tree-item cc-tree-inline-create-row"
        style={{ paddingLeft: `${8 + depth * 14}px` }}
        data-testid="explorer-inline-create-row"
      >
        {renderIndentGuides(depth)}
        <InlinePathForm
          ariaLabel={isFile ? 'New file path' : 'New folder path'}
          placeholder={isFile ? `${createTargetFolder}/foo.c` : `${createTargetFolder}/sub`}
          submitLabel={isFile ? 'Add' : 'Add Folder'}
          value={newEntryInput}
          onChange={setNewEntryInput}
          onConfirm={isFile ? handleConfirmCreateFile : handleConfirmCreateFolder}
          onCancel={resetCreateState}
        />
      </div>
    );
  };

  const renderRowActions = (row: FlatExplorerRow) => {
    if (row.isProtected) return null;
    const kind = row.kind === 'folder' ? 'folder' : 'file';
    return (
      <span className="cc-tree-row-actions">
        <button
          type="button"
          className="cc-tree-icon-btn"
          title={`Rename ${row.path}`}
          aria-label={`Rename ${row.path}`}
          onClick={() => {
            setRenamingTarget({ kind, path: row.path });
            setRenameValue(row.name);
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
          onClick={() => requestDelete(row)}
        >
          🗑
        </button>
      </span>
    );
  };

  const renderTreeRow = (row: FlatExplorerRow) => {
    const rowIndentStyle = { paddingLeft: `${8 + row.depth * 14}px` };
    const isSelected = selectedPath === row.path;

    if (renamingTarget?.path === row.path) {
      return (
        <div
          key={row.id}
          role="treeitem"
          data-explorer-path={row.path}
          className="cc-tree-item"
          style={rowIndentStyle}
        >
          {renderIndentGuides(row.depth)}
          <InlinePathForm
            ariaLabel={renamingTarget.kind === 'folder' ? 'Rename folder path' : 'Rename file path'}
            submitLabel="OK"
            value={renameValue}
            onChange={setRenameValue}
            onConfirm={handleConfirmRename}
            onCancel={() => {
              setRenamingTarget(null);
              setRenameValue('');
              setTreeError(null);
            }}
          />
        </div>
      );
    }

    if (row.kind === 'folder') {
      return (
        <div
          key={row.id}
          role="treeitem"
          aria-expanded={row.isExpanded}
          aria-selected={isSelected}
          data-explorer-path={row.path}
          className={`cc-tree-item cc-tree-folder-row ${isSelected ? 'is-selected' : ''}`}
        >
          {renderIndentGuides(row.depth)}
          <button
            type="button"
            className="cc-tree-row-btn cc-tree-folder-btn"
            style={rowIndentStyle}
            data-testid={`explorer-folder-${row.path}`}
            onClick={() => {
              setSelectedPath(row.path);
              toggleFolder(row.path);
            }}
          >
            <span className="cc-tree-chevron" aria-hidden="true">
              {row.isExpanded ? '▾' : '▸'}
            </span>
            <FolderSvgIcon isOpen={row.isExpanded} />
            <span className="cc-tree-label">{row.name}</span>
          </button>
          {renderRowActions(row)}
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

    const isActive = activeFilePath === row.path;
    const isFileSelected = isSelected || isActive;

    return (
      <div
        key={row.id}
        role="treeitem"
        aria-selected={isFileSelected}
        data-explorer-path={row.path}
        className={`cc-tree-item cc-tree-file-row ${isActive ? 'is-active' : ''} ${isSelected ? 'is-selected' : ''}`}
      >
        {renderIndentGuides(row.depth)}
        <button
          type="button"
          className={`cc-tree-row-btn cc-tree-file-btn ${isActive ? 'is-active' : ''}`}
          style={rowIndentStyle}
          data-testid={`explorer-file-${row.path}`}
          title={row.path}
          onClick={() => {
            setSelectedPath(row.path);
            onSelectFile(row.path);
          }}
        >
          <span className="cc-tree-chevron-spacer" aria-hidden="true" />
          <FileTypeSvgIcon fileName={row.name} />
          <span className="cc-tree-label">{row.name}</span>
        </button>
        {renderRowActions(row)}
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
            {treeError && <div className="cc-tree-error">{treeError}</div>}

            <div className="cc-explorer-tree" role="tree" aria-label="CHARGE_CRAFT files">
              {visibleRows.flatMap((row) => {
                const elements = [renderTreeRow(row)];
                if (creatingMode && row.kind === 'folder' && row.path === createTargetFolder) {
                  elements.push(renderInlineCreateRow(row.depth + 1)!);
                }
                return elements;
              })}
            </div>
          </div>
        )}
      </div>

      {pendingDelete && (
        <div
          className="cc-explorer-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="삭제 확인"
          data-testid="explorer-delete-modal"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setPendingDelete(null);
            }
          }}
        >
          <div className="cc-explorer-modal">
            <h3 className="cc-explorer-modal-title">
              {pendingDelete.kind === 'folder' ? '폴더 삭제 확인' : '파일 삭제 확인'}
            </h3>
            <p className="cc-explorer-modal-message">
              {pendingDelete.kind === 'folder'
                ? pendingDelete.affectedFileCount > 0
                  ? `'${pendingDelete.path}' 폴더와 하위 파일 ${pendingDelete.affectedFileCount}개를 삭제하시겠습니까?`
                  : `'${pendingDelete.path}' 빈 폴더를 삭제하시겠습니까?`
                : `'${pendingDelete.path}' 파일을 삭제하시겠습니까?`}
            </p>
            <div className="cc-explorer-modal-actions">
              <button
                type="button"
                className="cc-tree-mini-btn"
                data-testid="explorer-delete-cancel-btn"
                onClick={() => setPendingDelete(null)}
                autoFocus
              >
                취소
              </button>
              <button
                type="button"
                className="cc-tree-mini-btn cc-tree-danger-btn"
                data-testid="explorer-delete-confirm-btn"
                onClick={handleConfirmDelete}
              >
                삭제
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
