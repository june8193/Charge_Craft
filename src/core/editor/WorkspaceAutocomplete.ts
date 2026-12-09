import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete';
import { isPublicSystemHeaderPath } from '../starter/systemOverlay';
import type { CSymbolEntry, CSymbolKind, WorkspaceSymbolIndex } from './CSymbolIndexer';
import { isOffsetInCommentOrString } from './GoToDefinition';
import { pickPrimarySymbolEntry } from './SymbolHover';

export interface WorkspaceCompletionContext {
  content: string;
  offset: number;
  explicit: boolean;
  lineText: string;
  lineFrom: number;
}

export interface WorkspaceCompletionOptions {
  index: WorkspaceSymbolIndex;
  includeDirs: readonly string[];
  playerFilePaths: readonly string[];
  publicSystemHeaders: Record<string, string>;
}

const SYMBOL_COMPLETION_TYPE: Record<CSymbolKind, string> = {
  function: 'function',
  macro: 'constant',
  struct: 'class',
  union: 'type',
  enum: 'enum',
  enum_member: 'constant',
  typedef: 'type',
  variable: 'variable',
};

const WORD_BEFORE_RE = /[A-Za-z_][A-Za-z0-9_]*$/;
const WORD_VALID_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
const INCLUDE_BEFORE_RE = /^\s*#\s*include\s*(?:"([^"]*)|<([^>]*))$/;
const INCLUDE_VALID_RE = /^[^">\s]*$/;
const HEADER_EXT_RE = /\.h$/i;
const SYSTEM_INCLUDE_PREFIX = 'system/include/';

function toIncludeLabel(
  headerPath: string,
  currentFilePath: string,
  includeDirs: readonly string[],
): string {
  const normalized = headerPath.replace(/\\/g, '/').replace(/^\/+/, '');
  for (const dir of includeDirs) {
    const cleanDir = dir.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    if (cleanDir && normalized.startsWith(`${cleanDir}/`)) {
      return normalized.slice(cleanDir.length + 1);
    }
  }
  const slashIdx = currentFilePath.lastIndexOf('/');
  const currentDir = slashIdx === -1 ? '' : currentFilePath.slice(0, slashIdx);
  if (currentDir && normalized.startsWith(`${currentDir}/`)) {
    return normalized.slice(currentDir.length + 1);
  }
  return normalized;
}

function resolveIncludeCompletions(
  filePath: string,
  offset: number,
  textBeforeOnLine: string,
  options: WorkspaceCompletionOptions,
): CompletionResult | null {
  const match = INCLUDE_BEFORE_RE.exec(textBeforeOnLine);
  if (!match) {
    return null;
  }

  const isAngleBracket = match[2] !== undefined;
  const query = match[1] ?? match[2] ?? '';
  const from = offset - query.length;
  const byLabel = new Map<string, Completion>();

  const addCandidate = (label: string, detail: string, boost: number) => {
    const existing = byLabel.get(label);
    if (!existing || (existing.boost ?? 0) < boost) {
      byLabel.set(label, {
        label,
        type: 'file',
        detail,
        boost,
      });
    }
  };

  for (const path of options.playerFilePaths) {
    if (!HEADER_EXT_RE.test(path) || isPublicSystemHeaderPath(path)) {
      continue;
    }
    const label = toIncludeLabel(path, filePath, options.includeDirs);
    addCandidate(label, path, isAngleBracket ? 0 : 10);
  }

  for (const sysPath of Object.keys(options.publicSystemHeaders)) {
    if (!isPublicSystemHeaderPath(sysPath)) {
      continue;
    }
    const label = sysPath.startsWith(SYSTEM_INCLUDE_PREFIX)
      ? sysPath.slice(SYSTEM_INCLUDE_PREFIX.length)
      : sysPath;
    addCandidate(label, sysPath, isAngleBracket ? 10 : 0);
  }

  const completions = Array.from(byLabel.values());
  if (completions.length === 0) {
    return null;
  }

  return {
    from,
    to: offset,
    options: completions,
    validFor: INCLUDE_VALID_RE,
  };
}

function buildSymbolInfoText(
  primary: CSymbolEntry,
  entries: readonly CSymbolEntry[],
): string {
  const docComment =
    primary.docComment ??
    entries.find((e) => e.kind === primary.kind && e.docComment)?.docComment;
  const header = `${primary.signature}\n${primary.file}:${primary.line}`;
  return docComment ? `${header}\n\n${docComment}` : header;
}

/**
 * Resolves workspace C symbol completions (and `#include` header completions)
 * for the given file and cursor context.
 */
export function resolveWorkspaceCompletions(
  filePath: string,
  context: WorkspaceCompletionContext,
  options: WorkspaceCompletionOptions,
): CompletionResult | null {
  const { content, offset, explicit, lineText, lineFrom } = context;

  const textBeforeOnLine = lineText.slice(0, Math.max(0, offset - lineFrom));
  const includeResult = resolveIncludeCompletions(filePath, offset, textBeforeOnLine, options);
  if (includeResult) {
    return includeResult;
  }

  if (isOffsetInCommentOrString(content, offset)) {
    return null;
  }

  const wordMatch = WORD_BEFORE_RE.exec(textBeforeOnLine);
  const from = wordMatch ? offset - wordMatch[0].length : offset;

  if (!wordMatch && !explicit) {
    return null;
  }

  const completions: Completion[] = [];
  for (const entries of options.index.byName.values()) {
    const visible = entries.filter((e) => !e.isStatic || e.file === filePath);
    if (visible.length === 0) {
      continue;
    }
    const primary = pickPrimarySymbolEntry(visible, filePath);
    completions.push({
      label: primary.name,
      type: SYMBOL_COMPLETION_TYPE[primary.kind],
      detail: `${primary.signature} · ${primary.file}`,
      info: buildSymbolInfoText(primary, visible),
    });
  }

  if (completions.length === 0) {
    return null;
  }

  return {
    from,
    to: offset,
    options: completions,
    validFor: WORD_VALID_RE,
  };
}

/**
 * CodeMirror `CompletionContext` adapter for `resolveWorkspaceCompletions`.
 */
export function resolveCodeMirrorWorkspaceCompletions(
  filePath: string,
  context: CompletionContext,
  options: WorkspaceCompletionOptions,
): CompletionResult | null {
  const line = context.state.doc.lineAt(context.pos);
  return resolveWorkspaceCompletions(
    filePath,
    {
      content: context.state.doc.toString(),
      offset: context.pos,
      explicit: context.explicit,
      lineText: line.text,
      lineFrom: line.from,
    },
    options,
  );
}
