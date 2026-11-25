import type { ResolvedConceptEntry } from './CurriculumRegistry';

export type InlineTextSegment =
  | { type: 'text'; text: string }
  | { type: 'code'; text: string; concept?: ResolvedConceptEntry }
  | { type: 'term'; text: string; concept: ResolvedConceptEntry };

interface CompiledPattern {
  pattern: string;
  concept: ResolvedConceptEntry;
}

const ASCII_WORD_CHAR_RE = /[A-Za-z0-9_]/;

function isAsciiWordChar(ch: string | undefined): boolean {
  return ch !== undefined && ASCII_WORD_CHAR_RE.test(ch);
}

function hasWordBoundary(text: string, start: number, pattern: string): boolean {
  const firstChar = pattern[0];
  const lastChar = pattern[pattern.length - 1];
  if (isAsciiWordChar(firstChar) && start > 0 && isAsciiWordChar(text[start - 1])) {
    return false;
  }
  const end = start + pattern.length;
  if (isAsciiWordChar(lastChar) && end < text.length && isAsciiWordChar(text[end])) {
    return false;
  }
  return true;
}

function buildSortedPatterns(
  unlockedConcepts: readonly ResolvedConceptEntry[],
): CompiledPattern[] {
  const patterns: CompiledPattern[] = [];
  for (const concept of unlockedConcepts) {
    for (const pattern of concept.matchPatterns) {
      if (pattern.length > 0) {
        patterns.push({ pattern, concept });
      }
    }
  }
  patterns.sort((a, b) => b.pattern.length - a.pattern.length);
  return patterns;
}

/**
 * Tokenizes prose containing inline backtick code (`...`) and unlocked concept
 * patterns into typed segments. Enforces:
 * - Only unlocked concepts are matched
 * - At most one highlighted occurrence per concept ID per call (paragraph/item)
 * - Longest pattern wins at a given position
 * - ASCII word-boundary checks prevent partial identifier matches
 */
export function tokenizeInlineConcepts(
  text: string,
  unlockedConcepts: readonly ResolvedConceptEntry[],
): InlineTextSegment[] {
  if (!text) {
    return [];
  }

  const patterns = buildSortedPatterns(unlockedConcepts);
  const exactPatternMap = new Map<string, ResolvedConceptEntry>();
  for (const item of patterns) {
    if (!exactPatternMap.has(item.pattern)) {
      exactPatternMap.set(item.pattern, item.concept);
    }
  }

  const seenConceptIds = new Set<string>();
  const segments: InlineTextSegment[] = [];
  const parts = text.split(/(`[^`]+`)/g);

  for (const part of parts) {
    if (!part) {
      continue;
    }

    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      const inner = part.slice(1, -1);
      const matched = exactPatternMap.get(inner);
      if (matched && !seenConceptIds.has(matched.id)) {
        seenConceptIds.add(matched.id);
        segments.push({ type: 'code', text: inner, concept: matched });
      } else {
        segments.push({ type: 'code', text: inner });
      }
      continue;
    }

    let plainStart = 0;
    let cursor = 0;
    while (cursor < part.length) {
      let matchedPattern: CompiledPattern | undefined;
      for (const candidate of patterns) {
        if (seenConceptIds.has(candidate.concept.id)) {
          continue;
        }
        if (
          part.startsWith(candidate.pattern, cursor) &&
          hasWordBoundary(part, cursor, candidate.pattern)
        ) {
          matchedPattern = candidate;
          break;
        }
      }

      if (matchedPattern) {
        if (cursor > plainStart) {
          segments.push({ type: 'text', text: part.slice(plainStart, cursor) });
        }
        segments.push({
          type: 'term',
          text: matchedPattern.pattern,
          concept: matchedPattern.concept,
        });
        seenConceptIds.add(matchedPattern.concept.id);
        cursor += matchedPattern.pattern.length;
        plainStart = cursor;
      } else {
        cursor += 1;
      }
    }

    if (plainStart < part.length) {
      segments.push({ type: 'text', text: part.slice(plainStart) });
    }
  }

  return segments;
}
