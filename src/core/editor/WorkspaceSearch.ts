import { isPublicSystemHeaderPath } from '../starter/systemOverlay';

export const DEFAULT_MAX_TOTAL_RESULTS = 500;
export const DEFAULT_MAX_PER_FILE_RESULTS = 100;

export interface SearchableFileInput {
  path: string;
  content: string;
}

export interface WorkspaceSearchOptions {
  query: string;
  isCaseSensitive: boolean;
  isWholeWord: boolean;
  isRegex: boolean;
  maxTotalResults?: number;
  maxPerFileResults?: number;
}

export interface WorkspaceSearchMatch {
  file: string;
  line: number;
  column: number;
  lineText: string;
  matchStart: number;
  matchEnd: number;
}

export interface WorkspaceSearchFileGroup {
  file: string;
  matches: WorkspaceSearchMatch[];
}

export interface WorkspaceSearchResult {
  query: string;
  totalResults: number;
  fileCount: number;
  groups: WorkspaceSearchFileGroup[];
  truncated: boolean;
  error: string | null;
}

function isSearchablePlayerFile(filePath: string): boolean {
  const normalized = filePath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (isPublicSystemHeaderPath(normalized) || normalized.startsWith('system/')) {
    return false;
  }
  const baseName = normalized.split('/').pop() ?? '';
  if (baseName.startsWith('verify_')) {
    return false;
  }
  return (
    normalized.startsWith('docs/') ||
    normalized.startsWith('src/') ||
    normalized.startsWith('include/') ||
    normalized === 'Makefile'
  );
}

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function compileSearchPattern(
  options: WorkspaceSearchOptions,
): { regex: RegExp | null; error: string | null } {
  const { query, isCaseSensitive, isWholeWord, isRegex } = options;
  if (query.length === 0) {
    return { regex: null, error: null };
  }

  let pattern = isRegex ? query : escapeRegExp(query);
  if (isWholeWord) {
    pattern = `\\b(?:${pattern})\\b`;
  }

  const flags = isCaseSensitive ? 'g' : 'gi';
  try {
    return { regex: new RegExp(pattern, flags), error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid regular expression';
    return { regex: null, error: message };
  }
}

/**
 * Searches player VFS files (`docs/`, `src/`, `include/`, `Makefile`) for text or regex matches,
 * excluding public system headers and internal verification files.
 */
export function searchWorkspaceFiles(
  files: readonly SearchableFileInput[],
  options: WorkspaceSearchOptions,
): WorkspaceSearchResult {
  const maxTotal = Math.max(1, options.maxTotalResults ?? DEFAULT_MAX_TOTAL_RESULTS);
  const maxPerFile = Math.max(1, options.maxPerFileResults ?? DEFAULT_MAX_PER_FILE_RESULTS);

  const { regex, error } = compileSearchPattern(options);
  if (error || !regex) {
    return {
      query: options.query,
      totalResults: 0,
      fileCount: 0,
      groups: [],
      truncated: false,
      error,
    };
  }

  const searchableFiles = [...files]
    .filter((file) => isSearchablePlayerFile(file.path))
    .sort((a, b) => a.path.localeCompare(b.path));

  const groups: WorkspaceSearchFileGroup[] = [];
  let totalResults = 0;
  let truncated = false;

  for (const file of searchableFiles) {
    if (totalResults >= maxTotal) {
      truncated = true;
      break;
    }

    const lines = file.content.split(/\r?\n/);
    const fileMatches: WorkspaceSearchMatch[] = [];

    for (let lineIdx = 0; lineIdx < lines.length; lineIdx += 1) {
      const lineText = lines[lineIdx];
      regex.lastIndex = 0;

      let match: RegExpExecArray | null;
      while ((match = regex.exec(lineText)) !== null) {
        if (match[0].length === 0) {
          if (regex.lastIndex >= lineText.length) {
            break;
          }
          regex.lastIndex += 1;
          continue;
        }

        if (totalResults >= maxTotal || fileMatches.length >= maxPerFile) {
          truncated = true;
          break;
        }

        fileMatches.push({
          file: file.path,
          line: lineIdx + 1,
          column: match.index + 1,
          lineText,
          matchStart: match.index,
          matchEnd: match.index + match[0].length,
        });
        totalResults += 1;
      }

      if (truncated && (totalResults >= maxTotal || fileMatches.length >= maxPerFile)) {
        break;
      }
    }

    if (fileMatches.length > 0) {
      groups.push({
        file: file.path,
        matches: fileMatches,
      });
    }
  }

  return {
    query: options.query,
    totalResults,
    fileCount: groups.length,
    groups,
    truncated,
    error: null,
  };
}
