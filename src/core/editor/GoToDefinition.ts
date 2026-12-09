import { isPublicSystemHeaderPath } from '../starter/systemOverlay';
import type {
  CIncludeDirective,
  CSymbolEntry,
  WorkspaceSymbolIndex,
} from './CSymbolIndexer';

export interface DefinitionLocation {
  file: string;
  line: number;
  column: number;
}

export type GoToDefinitionResult =
  | { kind: 'jumped'; target: DefinitionLocation }
  | { kind: 'no-toggle-available'; symbolName: string }
  | { kind: 'not-found' };

export interface GoToDefinitionOptions {
  includeDirs: readonly string[];
  playerFilePaths: readonly string[];
  publicSystemHeaders: Record<string, string>;
}

export interface TextRange {
  from: number;
  to: number;
}

const IDENT_CHAR_RE = /[A-Za-z0-9_]/;
const IDENT_START_RE = /[A-Za-z_]/;

function normalizeVfsPath(rawPath: string): string {
  const parts = rawPath.replace(/\\/g, '/').split('/');
  const out: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') {
      continue;
    }
    if (part === '..') {
      out.pop();
    } else {
      out.push(part);
    }
  }
  return out.join('/');
}

function getDirectory(filePath: string): string {
  const idx = filePath.lastIndexOf('/');
  return idx === -1 ? '' : filePath.slice(0, idx);
}

/**
 * Resolves an `#include` path in order:
 * 1. `includeDirs` (in declared order)
 * 2. current file's directory
 * 3. public system headers (`system/include/<path>`)
 */
export function resolveIncludePath(
  includePath: string,
  currentFilePath: string,
  options: GoToDefinitionOptions,
): string | null {
  const playerSet = new Set(options.playerFilePaths);
  const cleanInclude = includePath.replace(/\\/g, '/').replace(/^\/+/, '');

  for (const dir of options.includeDirs) {
    const cleanDir = dir.replace(/\\/g, '/').replace(/\/+$/, '');
    const candidate = normalizeVfsPath(cleanDir ? `${cleanDir}/${cleanInclude}` : cleanInclude);
    if (playerSet.has(candidate)) {
      return candidate;
    }
  }

  const currentDir = getDirectory(currentFilePath);
  const relativeCandidate = normalizeVfsPath(
    currentDir ? `${currentDir}/${cleanInclude}` : cleanInclude,
  );
  if (playerSet.has(relativeCandidate)) {
    return relativeCandidate;
  }

  const sysCandidate = normalizeVfsPath(`system/include/${cleanInclude}`);
  if (
    isPublicSystemHeaderPath(sysCandidate) &&
    Object.prototype.hasOwnProperty.call(options.publicSystemHeaders, sysCandidate)
  ) {
    return sysCandidate;
  }

  return null;
}

/** Returns true if `offset` falls inside a C comment (`//` or `/* *\/`) or string/char literal. */
export function isOffsetInCommentOrString(content: string, offset: number): boolean {
  const limit = Math.min(offset, content.length);
  let i = 0;
  let state: 'code' | 'line_comment' | 'block_comment' | 'string' | 'char' = 'code';

  while (i < limit) {
    const ch = content[i];
    const next = i + 1 < content.length ? content[i + 1] : '';

    if (state === 'line_comment') {
      if (ch === '\n') {
        state = 'code';
      }
      i += 1;
      continue;
    }

    if (state === 'block_comment') {
      if (ch === '*' && next === '/') {
        if (i + 2 > limit) {
          return true;
        }
        state = 'code';
        i += 2;
      } else {
        i += 1;
      }
      continue;
    }

    if (state === 'string') {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === '"') {
        state = 'code';
      }
      i += 1;
      continue;
    }

    if (state === 'char') {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === "'") {
        state = 'code';
      }
      i += 1;
      continue;
    }

    // state === 'code'
    if (ch === '/' && next === '/') {
      state = 'line_comment';
      i += 2;
      continue;
    }
    if (ch === '/' && next === '*') {
      state = 'block_comment';
      i += 2;
      continue;
    }
    if (ch === '"') {
      state = 'string';
      i += 1;
      continue;
    }
    if (ch === "'") {
      state = 'char';
      i += 1;
      continue;
    }
    i += 1;
  }

  return state !== 'code';
}

export function extractIdentifierAt(
  content: string,
  offset: number,
): { name: string; from: number; to: number } | null {
  if (offset < 0 || offset > content.length) {
    return null;
  }

  let probe = offset;
  if (
    (probe === content.length || !IDENT_CHAR_RE.test(content[probe])) &&
    probe > 0 &&
    IDENT_CHAR_RE.test(content[probe - 1])
  ) {
    probe -= 1;
  }

  if (probe < 0 || probe >= content.length || !IDENT_CHAR_RE.test(content[probe])) {
    return null;
  }

  let from = probe;
  while (from > 0 && IDENT_CHAR_RE.test(content[from - 1])) {
    from -= 1;
  }
  let to = probe + 1;
  while (to < content.length && IDENT_CHAR_RE.test(content[to])) {
    to += 1;
  }

  const name = content.slice(from, to);
  if (!IDENT_START_RE.test(name[0])) {
    return null;
  }

  return { name, from, to };
}

function findIncludeAtOffset(
  includes: readonly CIncludeDirective[],
  offset: number,
): CIncludeDirective | null {
  for (const inc of includes) {
    if (offset >= inc.pathFrom - 1 && offset <= inc.pathTo + 1) {
      return inc;
    }
  }
  return null;
}

function pickPreferredDefinition(
  entries: readonly CSymbolEntry[],
  currentFilePath: string,
): CSymbolEntry | null {
  const localStaticDef = entries.find(
    (e) => e.file === currentFilePath && e.isStatic && e.role === 'definition',
  );
  if (localStaticDef) {
    return localStaticDef;
  }

  const localDef = entries.find(
    (e) => e.file === currentFilePath && e.role === 'definition',
  );
  if (localDef) {
    return localDef;
  }

  const anyDef = entries.find((e) => e.role === 'definition');
  if (anyDef) {
    return anyDef;
  }

  return entries[0] ?? null;
}

function toLocation(entry: CSymbolEntry): DefinitionLocation {
  return {
    file: entry.file,
    line: entry.line,
    column: entry.column,
  };
}

type NavigableTarget =
  | { kind: 'include'; resolvedFile: string; range: TextRange }
  | { kind: 'symbol'; name: string; entries: readonly CSymbolEntry[]; range: TextRange };

function resolveNavigableTargetAt(
  filePath: string,
  content: string,
  offset: number,
  index: WorkspaceSymbolIndex,
  options: GoToDefinitionOptions,
): NavigableTarget | null {
  const fileIndex = index.files.get(filePath);
  if (fileIndex) {
    const inc = findIncludeAtOffset(fileIndex.includes, offset);
    if (inc) {
      const resolvedFile = resolveIncludePath(inc.path, filePath, options);
      return resolvedFile
        ? { kind: 'include', resolvedFile, range: { from: inc.pathFrom, to: inc.pathTo } }
        : null;
    }
  }

  if (isOffsetInCommentOrString(content, offset)) {
    return null;
  }

  const ident = extractIdentifierAt(content, offset);
  if (!ident) {
    return null;
  }

  const entries = index.byName.get(ident.name);
  if (!entries || entries.length === 0) {
    return null;
  }

  return {
    kind: 'symbol',
    name: ident.name,
    entries,
    range: { from: ident.from, to: ident.to },
  };
}

/**
 * Resolves Go to Definition at `offset` in `filePath`.
 * Supports `#include` path resolution, identifier definitions, and `.c` ↔ `.h` toggling.
 */
export function resolveDefinitionAt(
  filePath: string,
  content: string,
  offset: number,
  index: WorkspaceSymbolIndex,
  options: GoToDefinitionOptions,
): GoToDefinitionResult {
  const target = resolveNavigableTargetAt(filePath, content, offset, index, options);
  if (!target) {
    return { kind: 'not-found' };
  }

  if (target.kind === 'include') {
    return { kind: 'jumped', target: { file: target.resolvedFile, line: 1, column: 1 } };
  }

  // Check if cursor is already on a definition in the current file -> toggle to declaration (.h)
  const currentDef = target.entries.find(
    (e) =>
      e.file === filePath &&
      e.role === 'definition' &&
      offset >= e.from &&
      offset <= e.to,
  );
  if (currentDef) {
    const decl =
      target.entries.find((e) => e.role === 'declaration' && e.file !== filePath) ??
      target.entries.find((e) => e.role === 'declaration');
    if (decl) {
      return { kind: 'jumped', target: toLocation(decl) };
    }
    return { kind: 'no-toggle-available', symbolName: target.name };
  }

  const preferred = pickPreferredDefinition(target.entries, filePath);
  if (!preferred) {
    return { kind: 'not-found' };
  }

  return { kind: 'jumped', target: toLocation(preferred) };
}

/**
 * Returns the underline link range at `offset` when `Ctrl` (or `Meta`) is held,
 * or `null` if there is no navigable `#include` or symbol at that position.
 */
export function resolveHoverLinkRange(
  filePath: string,
  content: string,
  offset: number,
  index: WorkspaceSymbolIndex,
  options: GoToDefinitionOptions,
): TextRange | null {
  return resolveNavigableTargetAt(filePath, content, offset, index, options)?.range ?? null;
}
