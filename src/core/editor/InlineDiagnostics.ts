import type { BuildDiagnostic } from '../build/DiagnosticsParser';
import { buildLineStarts } from './CSymbolIndexer';
import { isCIdentContinueChar } from './CTokenScanner';

export interface DiagnosticSpan {
  diagnostic: BuildDiagnostic;
  from: number;
  to: number;
}

/**
 * Computes 0-based `[from, to)` document spans for `diagnostics` belonging to `filePath`.
 * Empty lines are skipped since CodeMirror mark decorations require `from < to`.
 */
export function computeDiagnosticSpans(
  content: string,
  filePath: string,
  diagnostics: readonly BuildDiagnostic[],
): DiagnosticSpan[] {
  const relevant = diagnostics.filter(
    (d) => d.file === filePath && d.line !== null && d.line >= 1,
  );
  if (relevant.length === 0 || content.length === 0) {
    return [];
  }

  const lineStarts = buildLineStarts(content);
  const spans: DiagnosticSpan[] = [];

  for (const diagnostic of relevant) {
    const lineNo = Math.min(diagnostic.line!, lineStarts.length);
    const lineFrom = lineStarts[lineNo - 1];
    let lineTo = lineNo < lineStarts.length ? lineStarts[lineNo] : content.length;
    while (lineTo > lineFrom && (content[lineTo - 1] === '\n' || content[lineTo - 1] === '\r')) {
      lineTo -= 1;
    }
    if (lineTo <= lineFrom) {
      continue;
    }

    let from = lineFrom;
    let to = lineTo;

    if (diagnostic.column !== null && diagnostic.column >= 1) {
      const colOffset = Math.min(lineFrom + (diagnostic.column - 1), lineTo);
      if (colOffset < lineTo) {
        if (isCIdentContinueChar(content.charCodeAt(colOffset))) {
          let identFrom = colOffset;
          while (identFrom > lineFrom && isCIdentContinueChar(content.charCodeAt(identFrom - 1))) {
            identFrom -= 1;
          }
          let identTo = colOffset + 1;
          while (identTo < lineTo && isCIdentContinueChar(content.charCodeAt(identTo))) {
            identTo += 1;
          }
          from = identFrom;
          to = identTo;
        } else {
          from = colOffset;
          to = Math.min(colOffset + 1, lineTo);
        }
      } else {
        from = Math.max(lineFrom, lineTo - 1);
        to = lineTo;
      }
    } else {
      let firstNonWs = lineFrom;
      while (firstNonWs < lineTo && /\s/.test(content[firstNonWs])) {
        firstNonWs += 1;
      }
      from = firstNonWs < lineTo ? firstNonWs : lineFrom;
      to = lineTo;
    }

    if (from < to) {
      spans.push({ diagnostic, from, to });
    }
  }

  return spans;
}
