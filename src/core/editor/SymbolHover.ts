import type { CSymbolEntry, CSymbolKind, WorkspaceSymbolIndex } from './CSymbolIndexer';
import { extractIdentifierAt, isOffsetInCommentOrString } from './GoToDefinition';

export interface SymbolHoverInfo {
  name: string;
  kind: CSymbolKind;
  kindLabel: string;
  signature: string;
  file: string;
  line: number;
  docComment: string | null;
}

const KIND_LABELS: Record<CSymbolKind, string> = {
  function: 'function',
  macro: 'macro',
  struct: 'struct',
  union: 'union',
  enum: 'enum',
  enum_member: 'enum',
  typedef: 'typedef',
  variable: 'variable',
};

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
 * Resolves hover signature, kind badge, definition location, and preceding doc comment
 * for the C symbol at `offset` (excluding comments and string/char literals).
 */
export function resolveSymbolHoverInfo(
  filePath: string,
  content: string,
  offset: number,
  index: WorkspaceSymbolIndex,
): SymbolHoverInfo | null {
  if (isOffsetInCommentOrString(content, offset)) {
    return null;
  }

  const ident = extractIdentifierAt(content, offset);
  if (!ident) {
    return null;
  }

  const candidates = index.byName.get(ident.name);
  if (!candidates || candidates.length === 0) {
    return null;
  }

  const primary = pickPrimarySymbolEntry(candidates, filePath);
  const docComment =
    primary.docComment ??
    candidates.find(
      (e) =>
        e.kind === primary.kind &&
        (!e.isStatic || e.file === currentFileOrPrimary(filePath, primary)) &&
        e.docComment,
    )?.docComment ??
    null;

  return {
    name: primary.name,
    kind: primary.kind,
    kindLabel: KIND_LABELS[primary.kind],
    signature: primary.signature,
    file: primary.file,
    line: primary.line,
    docComment,
  };
}

function currentFileOrPrimary(filePath: string, primary: CSymbolEntry): string {
  return primary.isStatic ? primary.file : filePath;
}
