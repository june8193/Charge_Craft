export type CLexerState = 'code' | 'line_comment' | 'block_comment' | 'string' | 'char';

export function isCIdentStartChar(code: number): boolean {
  return (
    (code >= 65 && code <= 90) || // A-Z
    (code >= 97 && code <= 122) || // a-z
    code === 95 // _
  );
}

export function isCIdentContinueChar(code: number): boolean {
  return isCIdentStartChar(code) || (code >= 48 && code <= 57); // 0-9
}

/**
 * Iterates over contiguous `'code'` ranges `[from, to)` in C source text,
 * skipping `//` line comments, `/* *\/` block comments, and `"..."` / `'...'` literals.
 * If `limit` is provided, scanning stops at `limit` and returns the final lexer state.
 */
export function scanCCodeRanges(
  content: string,
  onCodeRange: (from: number, to: number) => void,
  limit = content.length,
): CLexerState {
  const end = Math.min(limit, content.length);
  let i = 0;
  let state: CLexerState = 'code';
  let codeStart: number | null = 0;

  const flushCode = (to: number) => {
    if (codeStart !== null && to > codeStart) {
      onCodeRange(codeStart, to);
    }
    codeStart = null;
  };

  while (i < end) {
    const ch = content[i];
    const next = i + 1 < content.length ? content[i + 1] : '';

    if (state === 'line_comment') {
      if (ch === '\n') {
        state = 'code';
        codeStart = i + 1;
      }
      i += 1;
      continue;
    }

    if (state === 'block_comment') {
      if (ch === '*' && next === '/') {
        if (i + 2 > end) {
          return 'block_comment';
        }
        state = 'code';
        i += 2;
        codeStart = i;
      } else {
        i += 1;
      }
      continue;
    }

    if (state === 'string' || state === 'char') {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      const closingQuote = state === 'string' ? '"' : "'";
      if (ch === closingQuote) {
        state = 'code';
        codeStart = i + 1;
      }
      i += 1;
      continue;
    }

    // state === 'code'
    if (ch === '/' && next === '/') {
      flushCode(i);
      state = 'line_comment';
      i += 2;
      continue;
    }
    if (ch === '/' && next === '*') {
      flushCode(i);
      state = 'block_comment';
      i += 2;
      continue;
    }
    if (ch === '"') {
      flushCode(i);
      state = 'string';
      i += 1;
      continue;
    }
    if (ch === "'") {
      flushCode(i);
      state = 'char';
      i += 1;
      continue;
    }
    i += 1;
  }

  if (state === 'code') {
    flushCode(end);
  }
  return state;
}
