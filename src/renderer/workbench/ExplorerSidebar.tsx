import { useState } from 'react';

interface ExplorerSidebarProps {
  filePaths: readonly string[];
  activeFilePath: string;
  buildStage4Active?: boolean;
  onSelectFile: (path: string) => void;
  onCreateFile: (path: string) => string | null;
  onRenameFile: (oldPath: string, newPath: string) => string | null;
  onDeleteFile: (path: string) => void;
}

const LOCKED_WORKSPACE_SLOTS = [
  { label: '🔒 Makefile', unlockHint: 'Ch 4 해금' },
] as const;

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
}: ExplorerSidebarProps) {
  const [creatingFile, setCreatingFile] = useState(false);
  const [newFilePath, setNewFilePath] = useState('');
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [treeError, setTreeError] = useState<string | null>(null);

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
    if (renamingPath === path) {
      return (
        <InlinePathForm
          key={path}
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
      );
    }

    const isProtected = path === 'src/main.c' || path === 'Makefile';

    return (
      <div
        key={path}
        className={`cc-tree-file-row ${activeFilePath === path ? 'is-active' : ''}`}
      >
        <button
          type="button"
          className={`cc-tree-file ${activeFilePath === path ? 'is-active' : ''}`}
          data-testid={`explorer-file-${path}`}
          onClick={() => onSelectFile(path)}
        >
          {path}
        </button>
        {allowMutate && !isProtected && (
          <span className="cc-tree-row-actions">
            <button
              type="button"
              className="cc-tree-icon-btn"
              title={`Rename ${path}`}
              aria-label={`Rename ${path}`}
              onClick={() => {
                setRenamingPath(path);
                setRenameValue(path);
                setTreeError(null);
              }}
            >
              ✎
            </button>
            <button
              type="button"
              className="cc-tree-icon-btn"
              title={`Delete ${path}`}
              aria-label={`Delete ${path}`}
              onClick={() => onDeleteFile(path)}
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
        <button
          type="button"
          className="cc-tree-new-btn"
          data-testid="explorer-new-file-btn"
          onClick={() => {
            setCreatingFile((prev) => !prev);
            setTreeError(null);
          }}
        >
          + New File
        </button>
      </div>

      <div className="cc-docked-sidebar-body">
        {creatingFile && (
          <InlinePathForm
            ariaLabel="New file path"
            placeholder="src/foo.c or include/foo.h"
            submitLabel="Add"
            value={newFilePath}
            onChange={setNewFilePath}
            onConfirm={handleConfirmCreate}
            onCancel={() => {
              setCreatingFile(false);
              setTreeError(null);
            }}
          />
        )}
        {treeError && <div className="cc-tree-error">{treeError}</div>}

        {rootFiles.length > 0 && (
          <div className="cc-tree-group">
            {rootFiles.map((path) => renderFileRow(path, false))}
          </div>
        )}

        <div className="cc-tree-group">
          <div className="cc-tree-folder">include/</div>
          {includeFiles.length === 0 ? (
            <div className="cc-tree-empty">(empty)</div>
          ) : (
            includeFiles.map((path) => renderFileRow(path))
          )}
        </div>

        <div className="cc-tree-group">
          <div className="cc-tree-folder">src/</div>
          {srcFiles.map((path) => renderFileRow(path))}
        </div>

        {showLockedMakefile && (
          <div className="cc-tree-locked-list">
            {LOCKED_WORKSPACE_SLOTS.map((slot) => (
              <div
                key={slot.label}
                className="cc-tree-locked-item"
                title={`${slot.unlockHint} 시 해금됩니다`}
              >
                <span>{slot.label}</span>
                <span className="cc-lock-hint">{slot.unlockHint}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
