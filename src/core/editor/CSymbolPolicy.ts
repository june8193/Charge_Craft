import { isPublicSystemHeaderPath } from '../starter/systemOverlay';
import type { CSymbolEntry } from './CSymbolIndexer';

export interface IncludeResolutionOptions {
  includeDirs: readonly string[];
  playerFilePaths: readonly string[];
  publicSystemHeaders: Record<string, string>;
}

const SYSTEM_INCLUDE_PREFIX = 'system/include/';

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

function normalizeDirPrefix(dir: string): string {
  return dir.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
}

function getDirectory(filePath: string): string {
  const idx = filePath.lastIndexOf('/');
  return idx === -1 ? '' : filePath.slice(0, idx);
}

/**
 * Selects the single representative `CSymbolEntry` for a symbol name from `currentFilePath`.
 * Priority:
 * 1. `static` definition in `currentFilePath`
 * 2. `static` declaration in `currentFilePath`
 * 3. non-`static` definition in `currentFilePath`
 * 4. any non-`static` definition
 * 5. non-`static` declaration in `currentFilePath`
 * 6. any non-`static` entry, falling back to `entries[0]`
 */
export function pickPrimarySymbolEntry(
  entries: readonly CSymbolEntry[],
  currentFilePath: string,
): CSymbolEntry {
  const localStaticDef = entries.find(
    (e) => e.isStatic && e.file === currentFilePath && e.role === 'definition',
  );
  if (localStaticDef) return localStaticDef;

  const localStaticDecl = entries.find(
    (e) => e.isStatic && e.file === currentFilePath,
  );
  if (localStaticDecl) return localStaticDecl;

  const sameFileDef = entries.find(
    (e) => !e.isStatic && e.file === currentFilePath && e.role === 'definition',
  );
  if (sameFileDef) return sameFileDef;

  const anyDef = entries.find((e) => !e.isStatic && e.role === 'definition');
  if (anyDef) return anyDef;

  const sameFileDecl = entries.find((e) => !e.isStatic && e.file === currentFilePath);
  if (sameFileDecl) return sameFileDecl;

  return entries.find((e) => !e.isStatic) ?? entries[0];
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
  options: IncludeResolutionOptions,
): string | null {
  const playerSet = new Set(options.playerFilePaths);
  const cleanInclude = includePath.replace(/\\/g, '/').replace(/^\/+/, '');

  for (const dir of options.includeDirs) {
    const cleanDir = normalizeDirPrefix(dir);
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

  const sysCandidate = normalizeVfsPath(`${SYSTEM_INCLUDE_PREFIX}${cleanInclude}`);
  if (
    isPublicSystemHeaderPath(sysCandidate) &&
    Object.prototype.hasOwnProperty.call(options.publicSystemHeaders, sysCandidate)
  ) {
    return sysCandidate;
  }

  return null;
}

/**
 * Converts a header VFS path into its `#include` autocomplete label relative to
 * `includeDirs`, `currentFilePath`'s directory, or `system/include/`.
 */
export function toIncludeLabel(
  headerPath: string,
  currentFilePath: string,
  includeDirs: readonly string[],
): string {
  const normalized = headerPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (isPublicSystemHeaderPath(normalized) && normalized.startsWith(SYSTEM_INCLUDE_PREFIX)) {
    return normalized.slice(SYSTEM_INCLUDE_PREFIX.length);
  }
  for (const dir of includeDirs) {
    const cleanDir = normalizeDirPrefix(dir);
    if (cleanDir && normalized.startsWith(`${cleanDir}/`)) {
      return normalized.slice(cleanDir.length + 1);
    }
  }
  const currentDir = getDirectory(currentFilePath);
  if (currentDir && normalized.startsWith(`${currentDir}/`)) {
    return normalized.slice(currentDir.length + 1);
  }
  return normalized;
}
