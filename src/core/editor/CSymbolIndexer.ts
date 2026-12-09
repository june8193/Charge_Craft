import { cppLanguage } from '@codemirror/lang-cpp';
import type { SyntaxNode } from '@lezer/common';
import { isPublicSystemHeaderPath } from '../starter/systemOverlay';

export type CSymbolKind =
  | 'function'
  | 'macro'
  | 'struct'
  | 'union'
  | 'enum'
  | 'enum_member'
  | 'typedef'
  | 'variable';

export type CSymbolRole = 'definition' | 'declaration';

export interface CSymbolEntry {
  name: string;
  kind: CSymbolKind;
  role: CSymbolRole;
  file: string;
  line: number;
  column: number;
  from: number;
  to: number;
  isStatic: boolean;
  isSystemHeader: boolean;
  signature: string;
  docComment?: string;
}

export interface CIncludeDirective {
  path: string;
  isSystem: boolean;
  file: string;
  line: number;
  column: number;
  /** Offset range of the `#include` path token (inside quotes or angle brackets). */
  pathFrom: number;
  pathTo: number;
}

export interface FileSymbolIndex {
  file: string;
  symbols: CSymbolEntry[];
  includes: CIncludeDirective[];
}

export interface WorkspaceSymbolIndex {
  files: Map<string, FileSymbolIndex>;
  byName: Map<string, CSymbolEntry[]>;
}

export interface IndexableFileInput {
  path: string;
  content: string;
  mtimeSeq?: number;
}

const C_FILE_EXT_RE = /\.(c|h)$/i;

export function isIndexableCFile(filePath: string): boolean {
  return C_FILE_EXT_RE.test(filePath);
}

/** Precomputes 0-based character offsets for the start of each 1-based line. */
export function buildLineStarts(content: string): number[] {
  const starts = [0];
  for (let i = 0; i < content.length; i += 1) {
    if (content.charCodeAt(i) === 10 /* \n */) {
      starts.push(i + 1);
    }
  }
  return starts;
}

/** Converts a 0-based character offset to 1-based `{ line, column }`. */
export function offsetToLineColumn(
  lineStarts: readonly number[],
  offset: number,
): { line: number; column: number } {
  let lo = 0;
  let hi = lineStarts.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lineStarts[mid] <= offset) {
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  const lineIndex = Math.max(0, hi);
  return {
    line: lineIndex + 1,
    column: offset - lineStarts[lineIndex] + 1,
  };
}

function collapseWhitespace(text: string): string {
  return text.replace(/\\\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
}

function getLineSlice(content: string, lineStarts: readonly number[], lineIndex0: number): string {
  const start = lineStarts[lineIndex0];
  const end = lineIndex0 + 1 < lineStarts.length ? lineStarts[lineIndex0 + 1] : content.length;
  return content.slice(start, end).replace(/\r?\n$/, '');
}

/**
 * Extracts a contiguous doc comment (`///`, `//`, `/** ... *\/`, `/* ... *\/`)
 * immediately preceding `declarationLine1Based` (with no blank line in between).
 */
function extractPrecedingDocComment(
  content: string,
  lineStarts: readonly number[],
  declarationLine1Based: number,
): string | undefined {
  let idx = declarationLine1Based - 2; // 0-based line immediately above
  if (idx < 0) {
    return undefined;
  }

  const firstAbove = getLineSlice(content, lineStarts, idx).trim();
  if (!firstAbove) {
    return undefined;
  }

  if (firstAbove.startsWith('//')) {
    const lines: string[] = [];
    while (idx >= 0) {
      const trimmed = getLineSlice(content, lineStarts, idx).trim();
      if (!trimmed.startsWith('//')) {
        break;
      }
      lines.push(trimmed.replace(/^\/\/\/?\s?/, '').trimEnd());
      idx -= 1;
    }
    const text = lines.reverse().join('\n').trim();
    return text || undefined;
  }

  if (firstAbove.endsWith('*/')) {
    const rawLines: string[] = [];
    let foundStart = false;
    while (idx >= 0) {
      const line = getLineSlice(content, lineStarts, idx);
      rawLines.push(line);
      if (line.includes('/*')) {
        foundStart = true;
        break;
      }
      idx -= 1;
    }
    if (!foundStart) {
      return undefined;
    }
    rawLines.reverse();
    const cleaned = rawLines
      .map((line, i) => {
        let s = line.trim();
        if (i === 0) {
          const openIdx = s.indexOf('/*');
          s = s.slice(openIdx + 2);
          if (s.startsWith('*')) {
            s = s.slice(1);
          }
        }
        if (i === rawLines.length - 1) {
          const closeIdx = s.lastIndexOf('*/');
          if (closeIdx !== -1) {
            s = s.slice(0, closeIdx);
          }
        }
        s = s.replace(/^\s*\*\s?/, '').trim();
        return s;
      })
      .filter((line, i, arr) => line.length > 0 || (i > 0 && i < arr.length - 1));
    const text = cleaned.join('\n').trim();
    return text || undefined;
  }

  return undefined;
}

/**
 * Scans preprocessor `#include` and `#define` directives line-by-line,
 * supporting backslash (`\`) line continuations and skipping comments.
 */
function scanPreprocessorDirectives(
  filePath: string,
  content: string,
  lineStarts: readonly number[],
  isSystemHeader: boolean,
): { macros: CSymbolEntry[]; includes: CIncludeDirective[] } {
  const macros: CSymbolEntry[] = [];
  const includes: CIncludeDirective[] = [];
  let inBlockComment = false;
  let i = 0;

  while (i < lineStarts.length) {
    const lineStart = lineStarts[i];
    const lineEnd = i + 1 < lineStarts.length ? lineStarts[i + 1] : content.length;
    const rawLine = content.slice(lineStart, lineEnd);

    // Strip block comments on this line while tracking multi-line /* ... */
    let activeText = '';
    let idx = 0;
    while (idx < rawLine.length) {
      if (inBlockComment) {
        const closeIdx = rawLine.indexOf('*/', idx);
        if (closeIdx === -1) {
          idx = rawLine.length;
        } else {
          inBlockComment = false;
          idx = closeIdx + 2;
        }
      } else {
        const lineComment = rawLine.indexOf('//', idx);
        const blockStart = rawLine.indexOf('/*', idx);
        if (blockStart !== -1 && (lineComment === -1 || blockStart < lineComment)) {
          activeText += rawLine.slice(idx, blockStart);
          inBlockComment = true;
          idx = blockStart + 2;
        } else if (lineComment !== -1) {
          activeText += rawLine.slice(idx, lineComment);
          idx = rawLine.length;
        } else {
          activeText += rawLine.slice(idx);
          idx = rawLine.length;
        }
      }
    }

    const trimmedStart = activeText.trimStart();
    if (!trimmedStart.startsWith('#')) {
      i += 1;
      continue;
    }

    // Join backslash-continued lines
    let fullDirective = activeText;
    let endLineIdx = i;
    while (fullDirective.replace(/\r?\n$/, '').endsWith('\\') && endLineIdx + 1 < lineStarts.length) {
      endLineIdx += 1;
      const nextStart = lineStarts[endLineIdx];
      const nextEnd =
        endLineIdx + 1 < lineStarts.length ? lineStarts[endLineIdx + 1] : content.length;
      fullDirective += content.slice(nextStart, nextEnd);
    }

    const includeMatch = /^\s*#\s*include\s*(<([^>\r\n]+)>|"([^"\r\n]+)")/.exec(rawLine);
    if (includeMatch) {
      const isSystem = includeMatch[2] !== undefined;
      const incPath = (includeMatch[2] ?? includeMatch[3] ?? '').trim();
      if (incPath) {
        const tokenStartInLine = rawLine.indexOf(incPath, rawLine.indexOf('include'));
        const pathFrom = lineStart + tokenStartInLine;
        const pathTo = pathFrom + incPath.length;
        includes.push({
          path: incPath,
          isSystem,
          file: filePath,
          line: i + 1,
          column: tokenStartInLine + 1,
          pathFrom,
          pathTo,
        });
      }
      i = endLineIdx + 1;
      continue;
    }

    const defineMatch = /^(\s*#\s*define\s+)([A-Za-z_][A-Za-z0-9_]*)/.exec(fullDirective);
    if (defineMatch) {
      const name = defineMatch[2];
      const nameOffsetInLine = rawLine.indexOf(name, rawLine.indexOf('define'));
      const from = lineStart + Math.max(0, nameOffsetInLine);
      const to = from + name.length;
      const lineNumber = i + 1;
      macros.push({
        name,
        kind: 'macro',
        role: 'definition',
        file: filePath,
        line: lineNumber,
        column: Math.max(0, nameOffsetInLine) + 1,
        from,
        to,
        isStatic: false,
        isSystemHeader,
        signature: collapseWhitespace(fullDirective),
        docComment: extractPrecedingDocComment(content, lineStarts, lineNumber),
      });
    }

    i = endLineIdx + 1;
  }

  return { macros, includes };
}

function hasChildNamed(node: SyntaxNode, name: string): boolean {
  for (let ch = node.firstChild; ch; ch = ch.nextSibling) {
    if (ch.name === name) {
      return true;
    }
  }
  return false;
}

function findDescendantNamed(node: SyntaxNode, name: string): SyntaxNode | null {
  for (let ch = node.firstChild; ch; ch = ch.nextSibling) {
    if (ch.name === name) {
      return ch;
    }
    const nested = findDescendantNamed(ch, name);
    if (nested) {
      return nested;
    }
  }
  return null;
}

/**
 * Extracts the declared identifier node from a declarator subtree
 * (handles Identifier, PointerDeclarator, ArrayDeclarator, ParenthesizedDeclarator, FunctionDeclarator).
 */
function extractDeclaratorNameNode(node: SyntaxNode): SyntaxNode | null {
  if (node.name === 'Identifier' || node.name === 'TypeIdentifier' || node.name === 'FieldIdentifier') {
    return node;
  }
  if (node.name === 'FunctionDeclarator') {
    const first = node.firstChild;
    return first ? extractDeclaratorNameNode(first) : null;
  }
  if (
    node.name === 'PointerDeclarator' ||
    node.name === 'ArrayDeclarator' ||
    node.name === 'ParenthesizedDeclarator' ||
    node.name === 'InitDeclarator'
  ) {
    for (let ch = node.firstChild; ch; ch = ch.nextSibling) {
      const found = extractDeclaratorNameNode(ch);
      if (found) {
        return found;
      }
    }
  }
  return null;
}

function extractDeclarationNameNode(declNode: SyntaxNode): SyntaxNode | null {
  // Iterate to the last declarator/identifier child so leading type specifiers
  // (e.g. `u32_t g_count;` or `typedef u32_t my_u32;`) are not mistaken for the declared name.
  let lastMatch: SyntaxNode | null = null;
  for (let ch = declNode.firstChild; ch; ch = ch.nextSibling) {
    if (
      ch.name === 'InitDeclarator' ||
      ch.name === 'PointerDeclarator' ||
      ch.name === 'ArrayDeclarator' ||
      ch.name === 'ParenthesizedDeclarator' ||
      ch.name === 'FunctionDeclarator' ||
      ch.name === 'Identifier' ||
      ch.name === 'TypeIdentifier'
    ) {
      const found = extractDeclaratorNameNode(ch);
      if (found) {
        lastMatch = found;
      }
    }
  }
  return lastMatch;
}

/** Indexes a single `.c` or `.h` file using `@lezer/cpp` and the preprocessor scanner. */
export function indexCFile(filePath: string, content: string): FileSymbolIndex {
  const isSystemHeader = isPublicSystemHeaderPath(filePath);
  const lineStarts = buildLineStarts(content);
  const { macros, includes } = scanPreprocessorDirectives(
    filePath,
    content,
    lineStarts,
    isSystemHeader,
  );
  const symbols: CSymbolEntry[] = [...macros];

  const makeEntry = (
    nameNode: SyntaxNode,
    kind: CSymbolKind,
    role: CSymbolRole,
    isStatic: boolean,
    signatureNode: SyntaxNode,
    sigEndOverride?: number,
  ): CSymbolEntry => {
    const { line, column } = offsetToLineColumn(lineStarts, nameNode.from);
    const sigRaw = content.slice(signatureNode.from, sigEndOverride ?? signatureNode.to);
    const sigStartLine = offsetToLineColumn(lineStarts, signatureNode.from).line;
    return {
      name: content.slice(nameNode.from, nameNode.to),
      kind,
      role,
      file: filePath,
      line,
      column,
      from: nameNode.from,
      to: nameNode.to,
      isStatic,
      isSystemHeader,
      signature: collapseWhitespace(sigRaw),
      docComment: extractPrecedingDocComment(content, lineStarts, sigStartLine),
    };
  };

  const extractTagAndEnumMembers = (specNode: SyntaxNode, isStatic: boolean): void => {
    const tagNode = specNode.getChild('TypeIdentifier');
    if ((specNode.name === 'StructSpecifier' || specNode.name === 'UnionSpecifier') && tagNode) {
      const kind = specNode.name === 'StructSpecifier' ? 'struct' : 'union';
      const hasBody = hasChildNamed(specNode, 'FieldDeclarationList');
      symbols.push(
        makeEntry(tagNode, kind, hasBody ? 'definition' : 'declaration', isStatic, specNode),
      );
    } else if (specNode.name === 'EnumSpecifier') {
      const hasBody = hasChildNamed(specNode, 'EnumeratorList');
      if (tagNode) {
        symbols.push(
          makeEntry(tagNode, 'enum', hasBody ? 'definition' : 'declaration', isStatic, specNode),
        );
      }
      const enumList = specNode.getChild('EnumeratorList');
      if (enumList) {
        for (let ch = enumList.firstChild; ch; ch = ch.nextSibling) {
          if (ch.name === 'Enumerator') {
            const memberId = ch.getChild('Identifier');
            if (memberId) {
              symbols.push(makeEntry(memberId, 'enum_member', 'definition', false, ch));
            }
          }
        }
      }
    }
  };

  const extractChildTagSpecifiers = (parentNode: SyntaxNode, isStatic: boolean): void => {
    for (let ch = parentNode.firstChild; ch; ch = ch.nextSibling) {
      if (
        ch.name === 'StructSpecifier' ||
        ch.name === 'UnionSpecifier' ||
        ch.name === 'EnumSpecifier'
      ) {
        extractTagAndEnumMembers(ch, isStatic);
      }
    }
  };

  const tree = cppLanguage.parser.parse(content);
  const top = tree.topNode;

  for (let node = top.firstChild; node; node = node.nextSibling) {
    if (node.name === 'FunctionDefinition') {
      const isStatic = hasChildNamed(node, 'static');
      const fnDecl = findDescendantNamed(node, 'FunctionDeclarator');
      const nameNode = fnDecl ? extractDeclaratorNameNode(fnDecl) : null;
      if (nameNode) {
        const body = node.getChild('CompoundStatement');
        symbols.push(makeEntry(nameNode, 'function', 'definition', isStatic, node, body?.from));
      }
      continue;
    }

    if (node.name === 'TypeDefinition') {
      extractChildTagSpecifiers(node, false);
      const nameNode = extractDeclarationNameNode(node);
      if (nameNode) {
        symbols.push(makeEntry(nameNode, 'typedef', 'definition', false, node));
      }
      continue;
    }

    if (
      node.name === 'StructSpecifier' ||
      node.name === 'UnionSpecifier' ||
      node.name === 'EnumSpecifier'
    ) {
      extractTagAndEnumMembers(node, false);
      continue;
    }

    if (node.name === 'Declaration') {
      const isStatic = hasChildNamed(node, 'static');
      const isExtern = hasChildNamed(node, 'extern');
      extractChildTagSpecifiers(node, isStatic);
      const fnDecl = findDescendantNamed(node, 'FunctionDeclarator');
      if (fnDecl) {
        const nameNode = extractDeclaratorNameNode(fnDecl);
        if (nameNode) {
          symbols.push(makeEntry(nameNode, 'function', 'declaration', isStatic, node));
        }
      } else {
        const nameNode = extractDeclarationNameNode(node);
        if (nameNode) {
          symbols.push(
            makeEntry(
              nameNode,
              'variable',
              isExtern ? 'declaration' : 'definition',
              isStatic,
              node,
            ),
          );
        }
      }
    }
  }

  return {
    file: filePath,
    symbols,
    includes,
  };
}

interface CachedFileEntry {
  content: string;
  mtimeSeq?: number;
  index: FileSymbolIndex;
}

/**
 * Incremental workspace C symbol indexer with per-file caching.
 * Indexes player `.c`/`.h` files and public system headers (`system/include/*.h`).
 */
export class WorkspaceSymbolIndexer {
  private readonly cache = new Map<string, CachedFileEntry>();

  indexWorkspace(
    playerFiles: readonly IndexableFileInput[],
    publicSystemHeaders: Record<string, string>,
  ): WorkspaceSymbolIndex {
    const activeFiles = new Map<string, IndexableFileInput>();

    for (const file of playerFiles) {
      if (isIndexableCFile(file.path) && !isPublicSystemHeaderPath(file.path)) {
        activeFiles.set(file.path, file);
      }
    }
    for (const [headerPath, content] of Object.entries(publicSystemHeaders)) {
      if (isPublicSystemHeaderPath(headerPath)) {
        activeFiles.set(headerPath, { path: headerPath, content });
      }
    }

    // Prune removed files
    for (const cachedPath of this.cache.keys()) {
      if (!activeFiles.has(cachedPath)) {
        this.cache.delete(cachedPath);
      }
    }

    const files = new Map<string, FileSymbolIndex>();
    const byName = new Map<string, CSymbolEntry[]>();

    for (const [filePath, input] of activeFiles.entries()) {
      const cached = this.cache.get(filePath);
      let fileIndex: FileSymbolIndex;
      if (
        cached &&
        cached.content === input.content &&
        (input.mtimeSeq === undefined || cached.mtimeSeq === input.mtimeSeq)
      ) {
        fileIndex = cached.index;
      } else {
        fileIndex = indexCFile(filePath, input.content);
        this.cache.set(filePath, {
          content: input.content,
          mtimeSeq: input.mtimeSeq,
          index: fileIndex,
        });
      }

      files.set(filePath, fileIndex);
      for (const sym of fileIndex.symbols) {
        const list = byName.get(sym.name);
        if (list) {
          list.push(sym);
        } else {
          byName.set(sym.name, [sym]);
        }
      }
    }

    return { files, byName };
  }

  clear(): void {
    this.cache.clear();
  }
}
