import { isPublicSystemHeaderPath } from '../starter/systemOverlay';
import {
  buildLineStarts,
  isIndexableCFile,
  offsetToLineColumn,
  type CSymbolEntry,
  type IndexableFileInput,
  type WorkspaceSymbolIndex,
} from './CSymbolIndexer';
import {
  isCIdentContinueChar,
  isCIdentStartChar,
  scanCCodeRanges,
} from './CTokenScanner';
import { extractIdentifierAt, isOffsetInCommentOrString } from './GoToDefinition';

export type ReferenceRole = 'definition' | 'declaration' | 'reference';

export interface SymbolReference {
  file: string;
  line: number;
  column: number;
  from: number;
  to: number;
  role: ReferenceRole;
  lineText: string;
  matchStart: number;
  matchEnd: number;
}

export interface FileReferenceGroup {
  file: string;
  items: SymbolReference[];
}

export interface FindReferencesResult {
  symbolName: string;
  totalCount: number;
  groups: FileReferenceGroup[];
  references: SymbolReference[];
}

export interface FindReferencesContext {
  index: WorkspaceSymbolIndex;
  playerFiles: readonly IndexableFileInput[];
  publicSystemHeaders: Record<string, string>;
}

const C_KEYWORDS = new Set([
  'auto',
  'break',
  'case',
  'char',
  'const',
  'continue',
  'default',
  'do',
  'double',
  'else',
  'enum',
  'extern',
  'float',
  'for',
  'goto',
  'if',
  'inline',
  'int',
  'long',
  'register',
  'restrict',
  'return',
  'short',
  'signed',
  'sizeof',
  'static',
  'struct',
  'switch',
  'typedef',
  'union',
  'unsigned',
  'void',
  'volatile',
  'while',
  '_Bool',
  '_Complex',
  '_Imaginary',
]);

interface RawMatch {
  from: number;
  to: number;
}

/**
 * Scans C source text for exact identifier matches equal to `targetName`,
 * skipping `//` comments, `/* *\/` comments, string/char literals, and `#include <...>` paths.
 */
function scanIdentifierMatches(content: string, targetName: string): RawMatch[] {
  const matches: RawMatch[] = [];

  scanCCodeRanges(content, (rangeFrom, rangeTo) => {
    let i = rangeFrom;
    while (i < rangeTo) {
      const ch = content[i];

      // Skip `#include <...>` angle-bracket path tokens
      if (ch === '#') {
        const lineEnd = content.indexOf('\n', i);
        const sliceEnd = lineEnd === -1 ? rangeTo : Math.min(lineEnd, rangeTo);
        const directiveLine = content.slice(i, sliceEnd);
        const includeAngleMatch = /^#\s*include\s*<[^>]*>/.exec(directiveLine);
        if (includeAngleMatch) {
          i += includeAngleMatch[0].length;
          continue;
        }
        i += 1;
        continue;
      }

      if (isCIdentStartChar(content.charCodeAt(i))) {
        let end = i + 1;
        while (end < rangeTo && isCIdentContinueChar(content.charCodeAt(end))) {
          end += 1;
        }
        if (end - i === targetName.length && content.slice(i, end) === targetName) {
          matches.push({ from: i, to: end });
        }
        i = end;
        continue;
      }

      i += 1;
    }
  });

  return matches;
}

function buildLinePreview(
  content: string,
  lineStarts: readonly number[],
  line: number,
  column: number,
  tokenLength: number,
): { lineText: string; matchStart: number; matchEnd: number } {
  const lineIndex = line - 1;
  const lineStart = lineStarts[lineIndex] ?? 0;
  const nextLineStart =
    lineIndex + 1 < lineStarts.length ? lineStarts[lineIndex + 1] : content.length;
  const rawLine = content.slice(lineStart, nextLineStart).replace(/\r?\n$/, '');
  const leadingWs = rawLine.length - rawLine.trimStart().length;
  const lineText = rawLine.trim();
  const matchStart = Math.max(0, Math.min(column - 1 - leadingWs, lineText.length));
  const matchEnd = Math.max(matchStart, Math.min(matchStart + tokenLength, lineText.length));
  return { lineText, matchStart, matchEnd };
}

function resolveRoleForMatch(
  fileSymbols: readonly CSymbolEntry[] | undefined,
  symbolName: string,
  from: number,
  to: number,
): ReferenceRole {
  if (!fileSymbols) {
    return 'reference';
  }
  for (const sym of fileSymbols) {
    if (sym.name === symbolName && sym.from === from && sym.to === to) {
      return sym.role;
    }
  }
  return 'reference';
}

function createSymbolReference(
  file: string,
  content: string,
  lineStarts: readonly number[],
  line: number,
  column: number,
  from: number,
  to: number,
  role: ReferenceRole,
): SymbolReference {
  const { lineText, matchStart, matchEnd } = buildLinePreview(
    content,
    lineStarts,
    line,
    column,
    to - from,
  );
  return {
    file,
    line,
    column,
    from,
    to,
    role,
    lineText,
    matchStart,
    matchEnd,
  };
}

function collectFileReferences(
  filePath: string,
  content: string,
  symbolName: string,
  fileSymbols: readonly CSymbolEntry[] | undefined,
): SymbolReference[] {
  const matches = scanIdentifierMatches(content, symbolName);
  if (matches.length === 0) {
    return [];
  }
  const lineStarts = buildLineStarts(content);
  return matches.map((m) => {
    const { line, column } = offsetToLineColumn(lineStarts, m.from);
    return createSymbolReference(
      filePath,
      content,
      lineStarts,
      line,
      column,
      m.from,
      m.to,
      resolveRoleForMatch(fileSymbols, symbolName, m.from, m.to),
    );
  });
}

function groupPriority(items: readonly SymbolReference[]): number {
  if (items.some((r) => r.role === 'definition')) {
    return 0;
  }
  if (items.some((r) => r.role === 'declaration')) {
    return 1;
  }
  return 2;
}

/**
 * Finds all workspace references for `symbolName` across player `.c`/`.h` files
 * and any public system header where the symbol is defined/declared.
 */
export function findReferencesForSymbol(
  symbolName: string,
  context: FindReferencesContext,
): FindReferencesResult | null {
  const { index, playerFiles, publicSystemHeaders } = context;
  if (!symbolName || (C_KEYWORDS.has(symbolName) && !index.byName.has(symbolName))) {
    return null;
  }

  const groups: FileReferenceGroup[] = [];

  for (const file of playerFiles) {
    if (!isIndexableCFile(file.path) || isPublicSystemHeaderPath(file.path)) {
      continue;
    }
    const fileSymbols = index.files.get(file.path)?.symbols;
    const items = collectFileReferences(file.path, file.content, symbolName, fileSymbols);
    if (items.length > 0) {
      groups.push({ file: file.path, items });
    }
  }

  // Include indexed definition/declaration locations in public system headers (if any)
  const indexedEntries = index.byName.get(symbolName) ?? [];
  const systemEntriesByFile = new Map<string, CSymbolEntry[]>();
  for (const entry of indexedEntries) {
    if (!entry.isSystemHeader || !isPublicSystemHeaderPath(entry.file)) {
      continue;
    }
    const list = systemEntriesByFile.get(entry.file);
    if (list) {
      list.push(entry);
    } else {
      systemEntriesByFile.set(entry.file, [entry]);
    }
  }

  for (const [sysPath, entries] of systemEntriesByFile.entries()) {
    const sysContent = publicSystemHeaders[sysPath];
    if (typeof sysContent !== 'string') {
      continue;
    }
    const lineStarts = buildLineStarts(sysContent);
    const items: SymbolReference[] = entries
      .slice()
      .sort((a, b) => a.line - b.line || a.column - b.column)
      .map((entry) =>
        createSymbolReference(
          sysPath,
          sysContent,
          lineStarts,
          entry.line,
          entry.column,
          entry.from,
          entry.to,
          entry.role,
        ),
      );
    if (items.length > 0) {
      groups.push({ file: sysPath, items });
    }
  }

  if (groups.length === 0) {
    return null;
  }

  groups.sort((a, b) => {
    const prioDiff = groupPriority(a.items) - groupPriority(b.items);
    if (prioDiff !== 0) {
      return prioDiff;
    }
    return a.file.localeCompare(b.file);
  });

  const references = groups.flatMap((g) => g.items);
  return {
    symbolName,
    totalCount: references.length,
    groups,
    references,
  };
}

/**
 * Resolves the identifier at `offset` in `content` (excluding comments/strings)
 * and finds all references across the workspace.
 */
export function findReferencesAt(
  content: string,
  offset: number,
  context: FindReferencesContext,
): FindReferencesResult | null {
  if (isOffsetInCommentOrString(content, offset)) {
    return null;
  }
  const ident = extractIdentifierAt(content, offset);
  if (!ident) {
    return null;
  }
  return findReferencesForSymbol(ident.name, context);
}
