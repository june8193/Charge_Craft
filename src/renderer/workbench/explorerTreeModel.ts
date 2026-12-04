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

const DEFAULT_ROOT_FOLDERS = ['include', 'src'] as const;
const LOCKED_MAKEFILE_HINT = 'Ch 4 해금';
const PROTECTED_EXPLORER_PATHS = new Set(['include', 'src', 'src/main.c', 'Makefile']);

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
