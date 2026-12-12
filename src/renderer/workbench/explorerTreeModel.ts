import { getEditableWorkspaceDomain } from '../../core/vfs/WorkspaceVfs';

export type ExplorerNodeKind = 'folder' | 'file' | 'locked';

export interface ExplorerTreeNode {
  id: string;
  kind: ExplorerNodeKind;
  name: string;
  path: string;
  depth: number;
  children: ExplorerTreeNode[];
  unlockHint?: string;
}

export interface BuildExplorerTreeOptions {
  showLockedMakefile?: boolean;
}

export interface FlatExplorerRow {
  id: string;
  kind: ExplorerNodeKind;
  name: string;
  path: string;
  depth: number;
  isExpanded: boolean;
  isProtected: boolean;
  unlockHint?: string;
}

const DEFAULT_ROOT_FOLDERS = ['docs', 'include', 'src'] as const;
const LOCKED_MAKEFILE_HINT = 'Ch 4 해금';
const PROTECTED_EXPLORER_PATHS = new Set(['docs', 'include', 'src', 'src/main.c', 'Makefile']);

interface MutableFolderNode {
  kind: 'folder';
  name: string;
  path: string;
  depth: number;
  folders: Map<string, MutableFolderNode>;
  files: Map<string, ExplorerTreeNode>;
}

function createMutableFolder(name: string, path: string, depth: number): MutableFolderNode {
  return {
    kind: 'folder',
    name,
    path,
    depth,
    folders: new Map(),
    files: new Map(),
  };
}

function normalizePathSegments(rawPath: string): string[] {
  return rawPath
    .trim()
    .replace(/\\/g, '/')
    .split('/')
    .filter((seg) => seg.length > 0 && seg !== '.');
}

function ensureFolderChain(root: MutableFolderNode, folderSegments: string[]): MutableFolderNode {
  let cursor = root;
  for (let i = 0; i < folderSegments.length; i += 1) {
    const seg = folderSegments[i];
    const nextPath = cursor.path ? `${cursor.path}/${seg}` : seg;
    let nextFolder = cursor.folders.get(seg);
    if (!nextFolder) {
      nextFolder = createMutableFolder(seg, nextPath, i);
      cursor.folders.set(seg, nextFolder);
    }
    cursor = nextFolder;
  }
  return cursor;
}

function compareNames(a: string, b: string): number {
  return a.localeCompare(b, 'en', { sensitivity: 'base' }) || a.localeCompare(b);
}

function freezeFolderChildren(folder: MutableFolderNode): ExplorerTreeNode[] {
  const sortedFolders: ExplorerTreeNode[] = Array.from(folder.folders.values())
    .sort((a, b) => compareNames(a.name, b.name))
    .map((child) => ({
      id: child.path,
      kind: 'folder',
      name: child.name,
      path: child.path,
      depth: child.depth,
      children: freezeFolderChildren(child),
    }));

  const sortedFiles: ExplorerTreeNode[] = Array.from(folder.files.values()).sort((a, b) =>
    compareNames(a.name, b.name),
  );

  return [...sortedFolders, ...sortedFiles];
}

/**
 * Builds a VS Code-style arbitrary-depth explorer tree from workspace file paths
 * and session-only empty folder paths, without Compact Folders.
 */
export function buildExplorerTree(
  filePaths: readonly string[],
  emptyFolders: readonly string[] = [],
  options: BuildExplorerTreeOptions = {},
): ExplorerTreeNode[] {
  const root = createMutableFolder('', '', -1);

  for (const defaultFolder of DEFAULT_ROOT_FOLDERS) {
    ensureFolderChain(root, [defaultFolder]);
  }

  for (const folderPath of emptyFolders) {
    const segments = normalizePathSegments(folderPath);
    if (segments.length > 0) {
      ensureFolderChain(root, segments);
    }
  }

  for (const filePath of filePaths) {
    const segments = normalizePathSegments(filePath);
    if (segments.length === 0) continue;
    const parentSegments = segments.slice(0, -1);
    const fileName = segments[segments.length - 1];
    const fullPath = segments.join('/');
    const parent = ensureFolderChain(root, parentSegments);
    parent.files.set(fileName, {
      id: fullPath,
      kind: 'file',
      name: fileName,
      path: fullPath,
      depth: parentSegments.length,
      children: [],
    });
  }

  const rootNodes = freezeFolderChildren(root);

  if (options.showLockedMakefile && !filePaths.includes('Makefile')) {
    rootNodes.push({
      id: '__locked__:Makefile',
      kind: 'locked',
      name: 'Makefile',
      path: 'Makefile',
      depth: 0,
      children: [],
      unlockHint: LOCKED_MAKEFILE_HINT,
    });
  }

  return rootNodes;
}

export function isProtectedExplorerPath(path: string): boolean {
  return PROTECTED_EXPLORER_PATHS.has(path);
}

/**
 * Flattens an explorer tree into visible rows in depth-first order, skipping children of collapsed folders.
 */
export function flattenExplorerTree(
  nodes: readonly ExplorerTreeNode[],
  collapsedFolders: ReadonlySet<string>,
): FlatExplorerRow[] {
  const rows: FlatExplorerRow[] = [];

  const visit = (list: readonly ExplorerTreeNode[]) => {
    for (const node of list) {
      const isExpanded = node.kind === 'folder' && !collapsedFolders.has(node.path);
      rows.push({
        id: node.id,
        kind: node.kind,
        name: node.name,
        path: node.path,
        depth: node.depth,
        isExpanded,
        isProtected: isProtectedExplorerPath(node.path),
        unlockHint: node.unlockHint,
      });
      if (node.kind === 'folder' && isExpanded) {
        visit(node.children);
      }
    }
  };

  visit(nodes);
  return rows;
}

/**
 * Collects all folder paths in the tree in depth-first order (for Collapse All).
 */
export function collectFolderPaths(nodes: readonly ExplorerTreeNode[]): string[] {
  const paths: string[] = [];

  const visit = (list: readonly ExplorerTreeNode[]) => {
    for (const node of list) {
      if (node.kind === 'folder') {
        paths.push(node.path);
        visit(node.children);
      }
    }
  };

  visit(nodes);
  return paths;
}

export type PathResolutionResult = { ok: true; path: string } | { ok: false; error: string };

function collectKnownFolders(
  filePaths: readonly string[],
  emptyFolders: readonly string[],
): Set<string> {
  const folders = new Set<string>(DEFAULT_ROOT_FOLDERS);
  const addAncestors = (segments: string[]) => {
    for (let i = 1; i <= segments.length; i += 1) {
      folders.add(segments.slice(0, i).join('/'));
    }
  };
  for (const folder of emptyFolders) {
    const segs = normalizePathSegments(folder);
    if (segs.length > 0) addAncestors(segs);
  }
  for (const file of filePaths) {
    const segs = normalizePathSegments(file);
    if (segs.length > 1) addAncestors(segs.slice(0, -1));
  }
  return folders;
}

function isEditableWorkspaceSubpath(path: string): boolean {
  return getEditableWorkspaceDomain(path) !== null;
}

function resolveCandidatePath(
  targetFolder: string,
  rawInput: string,
  allowTrailingSlash: boolean,
): PathResolutionResult {
  const trimmed = rawInput.trim().replace(/\\/g, '/');
  if (!trimmed || trimmed.startsWith('/')) {
    return { ok: false, error: '유효하지 않은 경로입니다.' };
  }
  if (!allowTrailingSlash && trimmed.endsWith('/')) {
    return { ok: false, error: '유효하지 않은 파일 경로입니다.' };
  }
  const cleaned = allowTrailingSlash ? trimmed.replace(/\/+$/g, '') : trimmed;
  if (!cleaned) {
    return { ok: false, error: '경로를 입력하세요.' };
  }
  const segments = cleaned.split('/');
  if (segments.some((seg) => seg.length === 0 || seg === '.' || seg === '..')) {
    return { ok: false, error: '유효하지 않은 경로입니다.' };
  }
  const hasExplicitRoot =
    isEditableWorkspaceSubpath(cleaned) ||
    cleaned === 'Makefile' ||
    cleaned.startsWith('system/');

  const baseFolder = isEditableWorkspaceSubpath(targetFolder) ? targetFolder : 'src';
  const fullPath = hasExplicitRoot ? cleaned : `${baseFolder}/${cleaned}`;
  return { ok: true, path: fullPath };
}

/**
 * Resolves the target folder (under src/ or include/) for New File / New Folder
 * from the currently selected explorer path, defaulting to 'src'.
 */
export function resolveTargetFolder(
  selectedPath: string | null,
  filePaths: readonly string[],
  emptyFolders: readonly string[] = [],
): string {
  if (!selectedPath) {
    return 'src';
  }
  const knownFolders = collectKnownFolders(filePaths, emptyFolders);
  if (knownFolders.has(selectedPath) && isEditableWorkspaceSubpath(selectedPath)) {
    return selectedPath;
  }
  const lastSlash = selectedPath.lastIndexOf('/');
  if (lastSlash > 0) {
    const parent = selectedPath.slice(0, lastSlash);
    if (isEditableWorkspaceSubpath(parent)) {
      return parent;
    }
  }
  return 'src';
}

/**
 * Resolves a New File inline input against the target folder, allowing explicit workspace prefixes.
 */
export function resolveNewFilePath(targetFolder: string, rawInput: string): PathResolutionResult {
  return resolveCandidatePath(targetFolder, rawInput, false);
}

/**
 * Validates and resolves a New Folder inline input under src/ or include/.
 */
export function resolveNewFolderPath(
  targetFolder: string,
  rawInput: string,
  filePaths: readonly string[],
  emptyFolders: readonly string[] = [],
): PathResolutionResult {
  const candidate = resolveCandidatePath(targetFolder, rawInput, true);
  if (!candidate.ok) {
    return candidate;
  }
  const folderPath = candidate.path;
  if (!folderPath.includes('/') || getEditableWorkspaceDomain(folderPath) === null) {
    return { ok: false, error: '폴더는 docs/, src/ 또는 include/ 하위에만 생성할 수 있습니다.' };
  }
  const knownFolders = collectKnownFolders(filePaths, emptyFolders);
  if (knownFolders.has(folderPath) || filePaths.includes(folderPath)) {
    return { ok: false, error: `이미 존재하는 경로입니다: ${folderPath}` };
  }
  const segments = folderPath.split('/');
  for (let i = 1; i < segments.length; i += 1) {
    const ancestor = segments.slice(0, i).join('/');
    if (filePaths.includes(ancestor)) {
      return { ok: false, error: `파일 하위에 폴더를 생성할 수 없습니다: ${ancestor}` };
    }
  }
  return { ok: true, path: folderPath };
}

export interface FolderRenamePlan {
  oldFolderPath: string;
  newFolderPath: string;
  fileRenames: Array<{ oldPath: string; newPath: string }>;
  emptyFolderRenames: Array<{ oldPath: string; newPath: string }>;
}

export interface FolderDeletePlan {
  folderPath: string;
  deletedFilePaths: string[];
  deletedEmptyFolders: string[];
}

function validateSingleSegmentName(
  rawName: string,
  kindLabel: string,
): PathResolutionResult {
  const trimmed = rawName.trim();
  if (!trimmed) {
    return { ok: false, error: `${kindLabel} 이름을 입력하세요.` };
  }
  if (trimmed.includes('/') || trimmed.includes('\\') || trimmed === '.' || trimmed === '..') {
    return { ok: false, error: `이름변경에는 ${kindLabel} 이름만 입력할 수 있습니다.` };
  }
  return { ok: true, path: trimmed };
}

function joinWithParent(targetPath: string, newName: string): string {
  const lastSlash = targetPath.lastIndexOf('/');
  return lastSlash > 0 ? `${targetPath.slice(0, lastSlash)}/${newName}` : newName;
}

/**
 * Resolves a basename-only file rename while blocking protected paths and path separators.
 */
export function resolveBasenameRenamePath(
  oldPath: string,
  rawNewName: string,
): PathResolutionResult {
  if (isProtectedExplorerPath(oldPath)) {
    return { ok: false, error: `보호된 파일은 이름을 변경할 수 없습니다: ${oldPath}` };
  }
  const nameCheck = validateSingleSegmentName(rawNewName, '파일');
  if (!nameCheck.ok) {
    return nameCheck;
  }
  return { ok: true, path: joinWithParent(oldPath, nameCheck.path) };
}

function getParentFolderPath(path: string): string {
  const lastSlash = path.lastIndexOf('/');
  return lastSlash > 0 ? path.slice(0, lastSlash) : '';
}

function getBaseName(path: string): string {
  const lastSlash = path.lastIndexOf('/');
  return lastSlash >= 0 ? path.slice(lastSlash + 1) : path;
}

function buildFolderSubtreeRenamePlan(
  oldFolderPath: string,
  newFolderPath: string,
  filePaths: readonly string[],
  emptyFolders: readonly string[],
  overlayFiles: Record<string, string>,
): { ok: true; plan: FolderRenamePlan } | { ok: false; error: string } {
  const prefix = `${oldFolderPath}/`;
  const nestedFiles = filePaths.filter((p) => p.startsWith(prefix));
  if (nestedFiles.some((p) => isProtectedExplorerPath(p))) {
    return { ok: false, error: '보호된 파일이 포함된 폴더는 변경할 수 없습니다.' };
  }

  if (newFolderPath === oldFolderPath) {
    return {
      ok: true,
      plan: {
        oldFolderPath,
        newFolderPath,
        fileRenames: [],
        emptyFolderRenames: [],
      },
    };
  }

  const knownFolders = collectKnownFolders(filePaths, emptyFolders);
  if (
    knownFolders.has(newFolderPath) ||
    filePaths.includes(newFolderPath) ||
    Object.prototype.hasOwnProperty.call(overlayFiles, newFolderPath)
  ) {
    return { ok: false, error: `이미 존재하는 경로입니다: ${newFolderPath}` };
  }

  const fileRenames = nestedFiles.map((oldPath) => ({
    oldPath,
    newPath: `${newFolderPath}${oldPath.slice(oldFolderPath.length)}`,
  }));

  for (const rename of fileRenames) {
    if (
      filePaths.includes(rename.newPath) ||
      Object.prototype.hasOwnProperty.call(overlayFiles, rename.newPath)
    ) {
      return { ok: false, error: `대상 경로가 충돌합니다: ${rename.newPath}` };
    }
  }

  const emptyFolderRenames = emptyFolders
    .filter((f) => f === oldFolderPath || f.startsWith(prefix))
    .map((oldPath) => ({
      oldPath,
      newPath: `${newFolderPath}${oldPath.slice(oldFolderPath.length)}`,
    }));

  return {
    ok: true,
    plan: {
      oldFolderPath,
      newFolderPath,
      fileRenames,
      emptyFolderRenames,
    },
  };
}

/**
 * Plans an atomic subfolder rename (nested files + session empty folders),
 * blocking protected paths, overlay collisions, and existing target collisions.
 */
export function planFolderRename(
  oldFolderPath: string,
  rawNewName: string,
  filePaths: readonly string[],
  emptyFolders: readonly string[] = [],
  overlayFiles: Record<string, string> = {},
): { ok: true; plan: FolderRenamePlan } | { ok: false; error: string } {
  if (isProtectedExplorerPath(oldFolderPath)) {
    return { ok: false, error: `보호된 폴더는 이름을 변경할 수 없습니다: ${oldFolderPath}` };
  }
  const nameCheck = validateSingleSegmentName(rawNewName, '폴더');
  if (!nameCheck.ok) {
    return nameCheck;
  }

  const newFolderPath = joinWithParent(oldFolderPath, nameCheck.path);
  return buildFolderSubtreeRenamePlan(
    oldFolderPath,
    newFolderPath,
    filePaths,
    emptyFolders,
    overlayFiles,
  );
}

export interface ExplorerMovePlan {
  sourceKind: 'file' | 'folder';
  sourcePath: string;
  targetFolderPath: string;
  newPath: string;
  changed: boolean;
  fileRenames: Array<{ oldPath: string; newPath: string }>;
  emptyFolderRenames: Array<{ oldPath: string; newPath: string }>;
}

export type ExplorerMovePlanResult =
  | { ok: true; plan: ExplorerMovePlan }
  | { ok: false; error: string };

function getMoveStructureError(
  sourceKind: 'file' | 'folder',
  sourcePath: string,
  targetFolderPath: string,
): string | null {
  if (isProtectedExplorerPath(sourcePath)) {
    return `보호된 항목은 이동할 수 없습니다: ${sourcePath}`;
  }
  const targetDomain = getEditableWorkspaceDomain(targetFolderPath);
  if (!targetDomain) {
    return '루트 레벨로는 이동할 수 없습니다. docs/, src/ 또는 include/ 하위 폴더에 드롭하세요.';
  }
  const sourceDomain = getEditableWorkspaceDomain(sourcePath);
  if (sourceDomain && sourceDomain !== targetDomain) {
    return sourceDomain === 'docs'
      ? 'docs/ 하위 문서나 폴더는 src/ 또는 include/로 이동할 수 없습니다.'
      : 'src/ 또는 include/의 코드 파일·폴더는 docs/로 이동할 수 없습니다.';
  }
  if (
    sourceKind === 'folder' &&
    (targetFolderPath === sourcePath || targetFolderPath.startsWith(`${sourcePath}/`))
  ) {
    return '자기 자신이나 하위 폴더로는 이동할 수 없습니다.';
  }
  return null;
}

/**
 * Returns whether dragging sourcePath onto targetFolderPath is structurally valid for drop highlighting.
 */
export function isValidExplorerDropTarget(
  sourceKind: 'file' | 'folder',
  sourcePath: string,
  targetFolderPath: string,
): boolean {
  if (getMoveStructureError(sourceKind, sourcePath, targetFolderPath) !== null) {
    return false;
  }
  return getParentFolderPath(sourcePath) !== targetFolderPath;
}

/**
 * Plans an atomic file or subfolder drag-and-drop move under src/ or include/,
 * blocking protected targets, root-level drops, self/descendant drops, and collisions.
 */
export function planExplorerMove(
  sourceKind: 'file' | 'folder',
  sourcePath: string,
  targetFolderPath: string,
  filePaths: readonly string[],
  emptyFolders: readonly string[] = [],
  overlayFiles: Record<string, string> = {},
): ExplorerMovePlanResult {
  const structureError = getMoveStructureError(sourceKind, sourcePath, targetFolderPath);
  if (structureError) {
    return { ok: false, error: structureError };
  }
  const knownFolders = collectKnownFolders(filePaths, emptyFolders);
  if (!knownFolders.has(targetFolderPath)) {
    return { ok: false, error: `유효하지 않은 대상 폴더입니다: ${targetFolderPath}` };
  }

  const newPath = `${targetFolderPath}/${getBaseName(sourcePath)}`;
  if (newPath === sourcePath) {
    return {
      ok: true,
      plan: {
        sourceKind,
        sourcePath,
        targetFolderPath,
        newPath,
        changed: false,
        fileRenames: [],
        emptyFolderRenames: [],
      },
    };
  }

  if (sourceKind === 'file') {
    if (
      filePaths.includes(newPath) ||
      knownFolders.has(newPath) ||
      Object.prototype.hasOwnProperty.call(overlayFiles, newPath)
    ) {
      return { ok: false, error: `이미 존재하는 경로입니다: ${newPath}` };
    }
    return {
      ok: true,
      plan: {
        sourceKind,
        sourcePath,
        targetFolderPath,
        newPath,
        changed: true,
        fileRenames: [{ oldPath: sourcePath, newPath }],
        emptyFolderRenames: [],
      },
    };
  }

  const folderResult = buildFolderSubtreeRenamePlan(
    sourcePath,
    newPath,
    filePaths,
    emptyFolders,
    overlayFiles,
  );
  if (!folderResult.ok) {
    return folderResult;
  }

  return {
    ok: true,
    plan: {
      sourceKind,
      sourcePath,
      targetFolderPath,
      newPath,
      changed: true,
      fileRenames: folderResult.plan.fileRenames,
      emptyFolderRenames: folderResult.plan.emptyFolderRenames,
    },
  };
}

/**
 * Plans an atomic subfolder delete (nested files + session empty folders),
 * blocking protected folders and folders containing protected files.
 */
export function planFolderDelete(
  folderPath: string,
  filePaths: readonly string[],
  emptyFolders: readonly string[] = [],
): { ok: true; plan: FolderDeletePlan } | { ok: false; error: string } {
  if (isProtectedExplorerPath(folderPath)) {
    return { ok: false, error: `보호된 폴더는 삭제할 수 없습니다: ${folderPath}` };
  }
  const prefix = `${folderPath}/`;
  const deletedFilePaths = filePaths.filter((p) => p.startsWith(prefix));
  if (deletedFilePaths.some((p) => isProtectedExplorerPath(p))) {
    return { ok: false, error: '보호된 파일이 포함된 폴더는 삭제할 수 없습니다.' };
  }
  const deletedEmptyFolders = emptyFolders.filter(
    (f) => f === folderPath || f.startsWith(prefix),
  );
  return {
    ok: true,
    plan: {
      folderPath,
      deletedFilePaths,
      deletedEmptyFolders,
    },
  };
}

export type ExplorerContextMenuAction =
  | 'new-file'
  | 'new-folder'
  | 'rename'
  | 'delete'
  | 'copy-path';

export interface ExplorerContextMenuItem {
  id: ExplorerContextMenuAction;
  label: string;
}

export type ExplorerContextTarget =
  | { kind: 'folder'; isProtected?: boolean }
  | { kind: 'file'; isProtected?: boolean }
  | { kind: 'empty' };

/**
 * Returns the VS Code-style context menu items for a folder, file, or empty explorer area.
 */
export function getExplorerContextMenuItems(
  target: ExplorerContextTarget,
): ExplorerContextMenuItem[] {
  if (target.kind === 'empty') {
    return [
      { id: 'new-file', label: 'New File' },
      { id: 'new-folder', label: 'New Folder' },
    ];
  }

  const items: ExplorerContextMenuItem[] = [];
  if (target.kind === 'folder') {
    items.push(
      { id: 'new-file', label: 'New File' },
      { id: 'new-folder', label: 'New Folder' },
    );
  }
  if (!target.isProtected) {
    items.push(
      { id: 'rename', label: 'Rename' },
      { id: 'delete', label: 'Delete' },
    );
  }
  items.push({ id: 'copy-path', label: 'Copy Path' });
  return items;
}

export type ExplorerArrowKey = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight';

export type ExplorerArrowResult =
  | { type: 'select'; path: string }
  | { type: 'expand'; folderPath: string }
  | { type: 'collapse'; folderPath: string }
  | { type: 'none' };

/**
 * Resolves VS Code explorer tree keyboard navigation for ArrowUp/ArrowDown/ArrowLeft/ArrowRight.
 */
export function resolveExplorerArrowNavigation(
  key: ExplorerArrowKey,
  visibleRows: readonly FlatExplorerRow[],
  selectedPath: string | null,
): ExplorerArrowResult {
  if (visibleRows.length === 0) {
    return { type: 'none' };
  }

  const currentIndex = selectedPath
    ? visibleRows.findIndex((row) => row.path === selectedPath)
    : -1;

  if (key === 'ArrowDown') {
    if (currentIndex === -1) {
      return { type: 'select', path: visibleRows[0].path };
    }
    if (currentIndex + 1 < visibleRows.length) {
      return { type: 'select', path: visibleRows[currentIndex + 1].path };
    }
    return { type: 'none' };
  }

  if (key === 'ArrowUp') {
    if (currentIndex === -1) {
      return { type: 'select', path: visibleRows[visibleRows.length - 1].path };
    }
    if (currentIndex > 0) {
      return { type: 'select', path: visibleRows[currentIndex - 1].path };
    }
    return { type: 'none' };
  }

  if (currentIndex === -1) {
    return { type: 'select', path: visibleRows[0].path };
  }

  const currentRow = visibleRows[currentIndex];

  if (key === 'ArrowRight') {
    if (currentRow.kind !== 'folder') {
      return { type: 'none' };
    }
    if (!currentRow.isExpanded) {
      return { type: 'expand', folderPath: currentRow.path };
    }
    const nextRow = visibleRows[currentIndex + 1];
    if (nextRow && nextRow.depth > currentRow.depth) {
      return { type: 'select', path: nextRow.path };
    }
    return { type: 'none' };
  }

  // ArrowLeft
  if (currentRow.kind === 'folder' && currentRow.isExpanded) {
    return { type: 'collapse', folderPath: currentRow.path };
  }
  const lastSlash = currentRow.path.lastIndexOf('/');
  if (lastSlash > 0) {
    const parentPath = currentRow.path.slice(0, lastSlash);
    if (visibleRows.some((row) => row.path === parentPath)) {
      return { type: 'select', path: parentPath };
    }
  }
  return { type: 'none' };
}

export interface ExplorerDiagnosticSummary {
  errorCount: number;
  warningCount: number;
  severity: 'error' | 'warning';
}

export interface ExplorerDiagnosticInput {
  file: string | null;
  severity: 'error' | 'warning';
}

function recordDiagnosticOnPath(
  map: Map<string, ExplorerDiagnosticSummary>,
  path: string,
  severity: 'error' | 'warning',
): void {
  const existing = map.get(path);
  if (!existing) {
    map.set(path, {
      errorCount: severity === 'error' ? 1 : 0,
      warningCount: severity === 'warning' ? 1 : 0,
      severity,
    });
    return;
  }
  const errorCount = existing.errorCount + (severity === 'error' ? 1 : 0);
  const warningCount = existing.warningCount + (severity === 'warning' ? 1 : 0);
  existing.errorCount = errorCount;
  existing.warningCount = warningCount;
  existing.severity = errorCount > 0 ? 'error' : 'warning';
}

/**
 * Aggregates file diagnostics and bubbles severity counts up to all ancestor folders.
 * Errors always take precedence over warnings when both exist under a file or folder.
 */
export function aggregateExplorerDiagnostics(
  diagnostics: readonly ExplorerDiagnosticInput[],
): Map<string, ExplorerDiagnosticSummary> {
  const summaryMap = new Map<string, ExplorerDiagnosticSummary>();

  for (const diag of diagnostics) {
    if (!diag.file) continue;
    const segments = normalizePathSegments(diag.file);
    if (segments.length === 0) continue;

    const filePath = segments.join('/');
    recordDiagnosticOnPath(summaryMap, filePath, diag.severity);

    for (let i = 1; i < segments.length; i += 1) {
      const ancestorPath = segments.slice(0, i).join('/');
      recordDiagnosticOnPath(summaryMap, ancestorPath, diag.severity);
    }
  }

  return summaryMap;
}
