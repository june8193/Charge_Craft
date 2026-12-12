import { useEffect, useMemo, useRef, useState } from 'react';
import { getEditableWorkspaceDomain } from '../../core/vfs/WorkspaceVfs';
import { resolveFileIconVariant, WorkbenchIcon } from './WorkbenchIcons';
import {
  aggregateExplorerDiagnostics,
  buildExplorerTree,
  collectFolderPaths,
  flattenExplorerTree,
  getExplorerContextMenuItems,
  isValidExplorerDropTarget,
  resolveBasenameRenamePath,
  resolveExplorerArrowNavigation,
  resolveNewFilePath,
  resolveNewFolderPath,
  resolveTargetFolder,
  type ExplorerContextMenuAction,
  type ExplorerDiagnosticInput,
  type ExplorerDiagnosticSummary,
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

export type MoveExplorerItemResult =
  | {
      ok: true;
      newPath: string;
      changed: boolean;
      emptyFolderRenames: Array<{ oldPath: string; newPath: string }>;
    }
  | { ok: false; error: string };

interface ExplorerSidebarProps {
  filePaths: readonly string[];
  activeFilePath: string;
  dirtyPaths?: ReadonlySet<string>;
  diagnostics?: readonly ExplorerDiagnosticInput[];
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
  onMoveExplorerItem?: (
    sourceKind: 'file' | 'folder',
    sourcePath: string,
    targetFolderPath: string,
    emptyFolders: readonly string[],
  ) => MoveExplorerItemResult;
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
  const variant = resolveFileIconVariant(fileName);
  const badge = FILE_BADGE_BY_VARIANT[variant];

  return (
    <svg
      className={`cc-tree-icon cc-tree-icon-${variant}`}
      data-file-icon-variant={variant}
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
      {variant === 'markdown' && (
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M5.1 12V8.4l1.45 1.7 1.45-1.7V12M10.25 8.2V12m-1-1.05 1 1.05 1-1.05"
        />
      )}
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
          if (e.key === 'Enter') {
            e.stopPropagation();
            onConfirm();
          }
          if (e.key === 'Escape') {
            e.stopPropagation();
            onCancel();
          }
        }}
        autoFocus
      />
      <button type="button" className="cc-tree-mini-btn" onClick={onConfirm}>
        {submitLabel}
      </button>
    </div>
  );
}

function formatDiagnosticTitle(summary: ExplorerDiagnosticSummary): string {
  const parts: string[] = [];
  if (summary.errorCount > 0) {
    parts.push(`${summary.errorCount} ${summary.errorCount === 1 ? 'error' : 'errors'}`);
  }
  if (summary.warningCount > 0) {
    parts.push(`${summary.warningCount} ${summary.warningCount === 1 ? 'warning' : 'warnings'}`);
  }
  return parts.join(', ');
}

export function ExplorerSidebar({
  filePaths,
  activeFilePath,
  dirtyPaths,
  diagnostics = [],
  buildStage4Active = false,
  onSelectFile,
  onCreateFile,
  onRenameFile,
  onDeleteFile,
  onRenameFolder,
  onDeleteFolder,
  onMoveExplorerItem,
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
  const [draggingItem, setDraggingItem] = useState<{
    kind: 'file' | 'folder';
    path: string;
  } | null>(null);
  const [dragOverFolderPath, setDragOverFolderPath] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    target:
      | { kind: 'folder' | 'file'; path: string; name: string; isProtected: boolean }
      | { kind: 'empty' };
  } | null>(null);
  const contextMenuRef = useRef<HTMLDivElement | null>(null);
  const treeRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!contextMenu) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (contextMenuRef.current && contextMenuRef.current.contains(e.target as Node)) {
        return;
      }
      setContextMenu(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setContextMenu(null);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [contextMenu]);

  const showLockedMakefile = !buildStage4Active && !filePaths.includes('Makefile');

  const tree = useMemo(
    () => buildExplorerTree(filePaths, emptyFolders, { showLockedMakefile }),
    [filePaths, emptyFolders, showLockedMakefile],
  );

  const visibleRows = useMemo(
    () => flattenExplorerTree(tree, collapsedFolders),
    [tree, collapsedFolders],
  );

  const diagnosticMap = useMemo(
    () => aggregateExplorerDiagnostics(diagnostics),
    [diagnostics],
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

  const startCreateInFolder = (mode: 'file' | 'folder', targetFolder: string) => {
    setIsWorkspaceExpanded(true);
    setTreeError(null);
    setCreateTargetFolder(targetFolder);
    expandFolderAncestors(targetFolder);
    setNewEntryInput('');
    setCreatingMode(mode);
  };

  const toggleCreateMode = (mode: 'file' | 'folder') => {
    if (creatingMode === mode) {
      setIsWorkspaceExpanded(true);
      resetCreateState();
      return;
    }
    const targetFolder = resolveTargetFolder(selectedPath, filePaths, emptyFolders);
    startCreateInFolder(mode, targetFolder);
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

  const remapFolderUiState = (
    oldFolderPath: string,
    newFolderPath: string,
    emptyFolderRenames: Array<{ oldPath: string; newPath: string }>,
  ) => {
    const emptyRenameMap = new Map(emptyFolderRenames.map((r) => [r.oldPath, r.newPath]));
    if (emptyRenameMap.size > 0) {
      setEmptyFolders((prev) => prev.map((f) => emptyRenameMap.get(f) ?? f));
    }
    const oldPrefix = `${oldFolderPath}/`;
    setCollapsedFolders((prev) => {
      const next = new Set<string>();
      for (const p of prev) {
        if (p === oldFolderPath || p.startsWith(oldPrefix)) {
          next.add(`${newFolderPath}${p.slice(oldFolderPath.length)}`);
        } else {
          next.add(p);
        }
      }
      return next;
    });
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
    remapFolderUiState(renamingTarget.path, result.newFolderPath, result.emptyFolderRenames);
    setSelectedPath(result.newFolderPath);
    setTreeError(null);
    setRenamingTarget(null);
    setRenameValue('');
  };

  const requestDelete = (target: {
    kind: 'folder' | 'file';
    path: string;
    name: string;
    isProtected: boolean;
  }) => {
    if (target.isProtected) return;
    setTreeError(null);
    const affectedFileCount =
      target.kind === 'folder'
        ? filePaths.filter((p) => p.startsWith(`${target.path}/`)).length
        : 1;
    setPendingDelete({
      kind: target.kind,
      path: target.path,
      name: target.name,
      affectedFileCount,
    });
  };

  const startRename = (kind: 'folder' | 'file', path: string, name: string) => {
    setRenamingTarget({ kind, path });
    setRenameValue(name);
    setTreeError(null);
  };

  const openRowContextMenu = (e: React.MouseEvent, row: FlatExplorerRow) => {
    e.preventDefault();
    e.stopPropagation();
    if (row.kind === 'locked') return;
    setSelectedPath(row.path);
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      target: {
        kind: row.kind,
        path: row.path,
        name: row.name,
        isProtected: row.isProtected,
      },
    });
  };

  const handleContextMenuAction = (action: ExplorerContextMenuAction) => {
    if (!contextMenu) return;
    const { target } = contextMenu;
    setContextMenu(null);

    if (action === 'new-file') {
      startCreateInFolder('file', target.kind === 'folder' ? target.path : 'src');
      return;
    }
    if (action === 'new-folder') {
      startCreateInFolder('folder', target.kind === 'folder' ? target.path : 'src');
      return;
    }
    if (target.kind === 'empty') return;

    if (action === 'copy-path') {
      void navigator.clipboard?.writeText(target.path)?.catch(() => {});
      return;
    }
    if (target.isProtected) return;
    if (action === 'rename') {
      startRename(target.kind, target.path, target.name);
      return;
    }
    if (action === 'delete') {
      requestDelete(target);
    }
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

  const handleTreeKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
      return;
    }
    if (creatingMode || renamingTarget || pendingDelete) {
      return;
    }
    if (e.key === 'Escape') {
      if (contextMenu) {
        e.preventDefault();
        setContextMenu(null);
      }
      return;
    }
    if (
      e.key === 'ArrowUp' ||
      e.key === 'ArrowDown' ||
      e.key === 'ArrowLeft' ||
      e.key === 'ArrowRight'
    ) {
      e.preventDefault();
      const nav = resolveExplorerArrowNavigation(e.key, visibleRows, selectedPath);
      if (nav.type === 'select') {
        setSelectedPath(nav.path);
      } else if (nav.type === 'expand') {
        expandFolderAncestors(nav.folderPath);
      } else if (nav.type === 'collapse') {
        setCollapsedFolders((prev) => new Set(prev).add(nav.folderPath));
      }
      return;
    }

    const selectedRow = selectedPath
      ? visibleRows.find((row) => row.path === selectedPath)
      : undefined;
    if (!selectedRow) return;

    if (e.key === 'Enter') {
      e.preventDefault();
      if (selectedRow.kind === 'folder') {
        toggleFolder(selectedRow.path);
      } else if (selectedRow.kind === 'file') {
        onSelectFile(selectedRow.path);
      }
      return;
    }

    if (selectedRow.isProtected || selectedRow.kind === 'locked') return;

    if (e.key === 'F2') {
      e.preventDefault();
      startRename(
        selectedRow.kind === 'folder' ? 'folder' : 'file',
        selectedRow.path,
        selectedRow.name,
      );
      return;
    }

    if (e.key === 'Delete') {
      e.preventDefault();
      requestDelete({
        kind: selectedRow.kind === 'folder' ? 'folder' : 'file',
        path: selectedRow.path,
        name: selectedRow.name,
        isProtected: selectedRow.isProtected,
      });
    }
  };
  const handleRowDragStart = (e: React.DragEvent, row: FlatExplorerRow) => {
    if (row.kind === 'locked' || row.isProtected) {
      e.preventDefault();
      setDraggingItem(null);
      setDragOverFolderPath(null);
      setTreeError(`보호된 항목은 이동할 수 없습니다: ${row.path}`);
      return;
    }
    const item = { kind: row.kind, path: row.path } as const;
    setTreeError(null);
    setDraggingItem(item);
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('application/x-cc-explorer-item', JSON.stringify(item));
    }
  };

  const handleRowDragEnd = () => {
    setDraggingItem(null);
    setDragOverFolderPath(null);
  };

  const resolveDraggedItem = (
    e: React.DragEvent,
  ): { kind: 'file' | 'folder'; path: string } | null => {
    if (draggingItem) return draggingItem;
    const raw = e.dataTransfer?.getData('application/x-cc-explorer-item');
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as { kind?: string; path?: string };
      if ((parsed.kind === 'file' || parsed.kind === 'folder') && typeof parsed.path === 'string') {
        return { kind: parsed.kind, path: parsed.path };
      }
    } catch {
      // ignore malformed drag payload
    }
    return null;
  };

  const handleDropOnTarget = (e: React.DragEvent, targetFolderPath: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverFolderPath(null);
    const item = resolveDraggedItem(e);
    setDraggingItem(null);
    if (!item || !onMoveExplorerItem) return;

    const result = onMoveExplorerItem(item.kind, item.path, targetFolderPath, emptyFolders);
    if (!result.ok) {
      setTreeError(result.error);
      return;
    }
    if (!result.changed) {
      setTreeError(null);
      return;
    }
    if (item.kind === 'folder') {
      remapFolderUiState(item.path, result.newPath, result.emptyFolderRenames);
    }
    if (targetFolderPath) {
      expandFolderAncestors(targetFolderPath);
    }
    setSelectedPath(result.newPath);
    setTreeError(null);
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
    const defaultSampleName =
      getEditableWorkspaceDomain(createTargetFolder) === 'docs'
        ? 'note.md'
        : createTargetFolder === 'include' || createTargetFolder.startsWith('include/')
          ? 'foo.h'
          : 'foo.c';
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
          placeholder={isFile ? `${createTargetFolder}/${defaultSampleName}` : `${createTargetFolder}/sub`}
          submitLabel={isFile ? 'Add' : 'Add Folder'}
          value={newEntryInput}
          onChange={setNewEntryInput}
          onConfirm={isFile ? handleConfirmCreateFile : handleConfirmCreateFolder}
          onCancel={resetCreateState}
        />
      </div>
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
      const diagSummary = diagnosticMap.get(row.path);
      const isDropTarget = dragOverFolderPath === row.path;
      const isDragging = draggingItem?.path === row.path;
      return (
        <div
          key={row.id}
          id={`explorer-treeitem-${row.id}`}
          role="treeitem"
          aria-expanded={row.isExpanded}
          aria-selected={isSelected}
          data-explorer-path={row.path}
          draggable={!row.isProtected}
          className={`cc-tree-item cc-tree-folder-row ${isSelected ? 'is-selected' : ''} ${isDropTarget ? 'is-drop-target' : ''} ${isDragging ? 'is-dragging' : ''} ${diagSummary ? `is-diag-${diagSummary.severity}` : ''}`}
          onContextMenu={(e) => openRowContextMenu(e, row)}
          onDragStart={(e) => handleRowDragStart(e, row)}
          onDragEnd={handleRowDragEnd}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (
              draggingItem &&
              isValidExplorerDropTarget(draggingItem.kind, draggingItem.path, row.path)
            ) {
              if (dragOverFolderPath !== row.path) {
                setDragOverFolderPath(row.path);
              }
            } else if (dragOverFolderPath === row.path) {
              setDragOverFolderPath(null);
            }
          }}
          onDragLeave={(e) => {
            if (
              dragOverFolderPath === row.path &&
              !e.currentTarget.contains(e.relatedTarget as Node | null)
            ) {
              setDragOverFolderPath(null);
            }
          }}
          onDrop={(e) => handleDropOnTarget(e, row.path)}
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
            {diagSummary && (
              <span className="cc-tree-status-indicators">
                <span
                  className={`cc-tree-diag-dot is-${diagSummary.severity}`}
                  data-testid={`explorer-folder-diag-${row.path}`}
                  title={formatDiagnosticTitle(diagSummary)}
                  aria-label={formatDiagnosticTitle(diagSummary)}
                />
              </span>
            )}
          </button>
        </div>
      );
    }

    if (row.kind === 'locked') {
      return (
        <div
          key={row.id}
          id={`explorer-treeitem-${row.id}`}
          role="treeitem"
          data-explorer-path={row.path}
          className="cc-tree-item cc-tree-locked-item"
          style={rowIndentStyle}
          title={`${row.unlockHint ?? ''} 시 해금됩니다`}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
        >
          {renderIndentGuides(row.depth)}
          <span className="cc-tree-locked-label">
            <WorkbenchIcon name="lock" size={12} />
            <span>{row.name}</span>
          </span>
          <span className="cc-lock-hint">{row.unlockHint}</span>
        </div>
      );
    }

    const isActive = activeFilePath === row.path;
    const isFileSelected = isSelected || isActive;
    const isDirty = dirtyPaths?.has(row.path) ?? false;
    const diagSummary = diagnosticMap.get(row.path);
    const isDragging = draggingItem?.path === row.path;

    return (
      <div
        key={row.id}
        id={`explorer-treeitem-${row.id}`}
        role="treeitem"
        aria-selected={isFileSelected}
        data-explorer-path={row.path}
        draggable={!row.isProtected}
        className={`cc-tree-item cc-tree-file-row ${isActive ? 'is-active' : ''} ${isSelected ? 'is-selected' : ''} ${isDragging ? 'is-dragging' : ''} ${diagSummary ? `is-diag-${diagSummary.severity}` : ''}`}
        onContextMenu={(e) => openRowContextMenu(e, row)}
        onDragStart={(e) => handleRowDragStart(e, row)}
        onDragEnd={handleRowDragEnd}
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
          {(isDirty || diagSummary) && (
            <span className="cc-tree-status-indicators">
              {isDirty && (
                <span
                  className="cc-tree-dirty-dot"
                  data-testid={`explorer-dirty-${row.path}`}
                  title="Unsaved changes"
                  aria-label="Unsaved changes"
                >
                  ●
                </span>
              )}
              {diagSummary && (
                <span
                  className={`cc-tree-diag-badge is-${diagSummary.severity}`}
                  data-testid={`explorer-diag-badge-${row.path}`}
                  title={formatDiagnosticTitle(diagSummary)}
                  aria-label={formatDiagnosticTitle(diagSummary)}
                >
                  {diagSummary.severity === 'error' ? diagSummary.errorCount : diagSummary.warningCount}
                </span>
              )}
            </span>
          )}
        </button>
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
          <div
            className="cc-docked-sidebar-body cc-explorer-body"
            data-testid="explorer-body"
            onContextMenu={(e) => {
              e.preventDefault();
              setContextMenu({ x: e.clientX, y: e.clientY, target: { kind: 'empty' } });
            }}
            onDragOver={(e) => {
              if (draggingItem) {
                e.preventDefault();
                if (dragOverFolderPath !== null) {
                  setDragOverFolderPath(null);
                }
              }
            }}
            onDrop={(e) => handleDropOnTarget(e, '')}
          >
            {treeError && <div className="cc-tree-error">{treeError}</div>}

            <div
              ref={treeRef}
              className="cc-explorer-tree"
              role="tree"
              aria-label="CHARGE_CRAFT files"
              tabIndex={0}
              aria-activedescendant={
                selectedPath
                  ? (() => {
                      const activeRow = visibleRows.find((r) => r.path === selectedPath);
                      return activeRow ? `explorer-treeitem-${activeRow.id}` : undefined;
                    })()
                  : undefined
              }
              onKeyDown={handleTreeKeyDown}
            >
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

      {contextMenu && (
        <div
          ref={contextMenuRef}
          className="cc-tab-context-menu cc-explorer-context-menu"
          data-testid="explorer-context-menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          role="menu"
        >
          {getExplorerContextMenuItems(contextMenu.target).map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              className="cc-tab-context-item cc-explorer-context-item"
              onClick={() => handleContextMenuAction(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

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
