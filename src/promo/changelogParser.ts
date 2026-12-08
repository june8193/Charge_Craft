export type ChangelogCategory = 'Added' | 'Changed' | 'Fixed' | 'Removed';

export interface ChangelogSection {
  category: ChangelogCategory | (string & {});
  items: string[];
}

export interface ChangelogRelease {
  version: string;
  date: string;
  sections: ChangelogSection[];
}

export type InlineMarkdownToken =
  | { type: 'text'; value: string }
  | { type: 'code'; value: string }
  | { type: 'strong'; children: InlineMarkdownToken[] }
  | { type: 'link'; label: string; href: string };

const RELEASE_HEADING_RE = /^## \[([^\]]+)\]\s*-\s*(\d{4}-\d{2}-\d{2})\s*$/;
const SECTION_HEADING_RE = /^###\s+(.+?)\s*$/;
const LIST_ITEM_RE = /^-\s+(.+)$/;
const PARENTHESIZED_BACKLOG_LINKS_RE =
  /\s*\((?:\[[^\]]*\]\(\.backlog\/[^)]+\)(?:\s*,\s*)?)+\)/g;
const STANDALONE_BACKLOG_LINK_RE = /\[[^\]]*\]\(\.backlog\/[^)]+\)/g;
const HTTPS_LINK_RE = /^\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/;

/**
 * Strips internal `.backlog/...` spec links from a changelog bullet item
 * without leaving empty parentheses, stray commas, or duplicate spaces.
 */
export function sanitizeChangelogItem(rawItem: string): string {
  return rawItem
    .replace(PARENTHESIZED_BACKLOG_LINKS_RE, '')
    .replace(STANDALONE_BACKLOG_LINK_RE, '')
    .replace(/\(\s*,\s*/g, '(')
    .replace(/\s*,\s*\)/g, ')')
    .replace(/\(\s*\)/g, '')
    .replace(/ {2,}/g, ' ')
    .trim();
}

/**
 * Parses Keep a Changelog formatted markdown into structured releases and
 * sanitized sections.
 */
export function parseChangelog(markdown: string): ChangelogRelease[] {
  const releases: ChangelogRelease[] = [];
  let currentRelease: ChangelogRelease | null = null;
  let currentSection: ChangelogSection | null = null;

  for (const line of markdown.split(/\r?\n/)) {
    const releaseMatch = RELEASE_HEADING_RE.exec(line);
    if (releaseMatch) {
      currentRelease = {
        version: releaseMatch[1].trim(),
        date: releaseMatch[2],
        sections: [],
      };
      releases.push(currentRelease);
      currentSection = null;
      continue;
    }

    if (!currentRelease) {
      continue;
    }

    const sectionMatch = SECTION_HEADING_RE.exec(line);
    if (sectionMatch) {
      currentSection = {
        category: sectionMatch[1].trim(),
        items: [],
      };
      currentRelease.sections.push(currentSection);
      continue;
    }

    const itemMatch = LIST_ITEM_RE.exec(line);
    if (itemMatch && currentSection) {
      const sanitized = sanitizeChangelogItem(itemMatch[1]);
      if (sanitized.length > 0) {
        currentSection.items.push(sanitized);
      }
    }
  }

  return releases;
}

function pushTextToken(tokens: InlineMarkdownToken[], value: string): void {
  if (value.length === 0) {
    return;
  }
  const prev = tokens[tokens.length - 1];
  if (prev && prev.type === 'text') {
    prev.value += value;
    return;
  }
  tokens.push({ type: 'text', value });
}

function tokenizeInlineCode(text: string): InlineMarkdownToken[] {
  const tokens: InlineMarkdownToken[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    const tickStart = text.indexOf('`', cursor);
    if (tickStart === -1) {
      pushTextToken(tokens, text.slice(cursor));
      break;
    }

    const tickEnd = text.indexOf('`', tickStart + 1);
    if (tickEnd === -1) {
      pushTextToken(tokens, text.slice(cursor));
      break;
    }

    pushTextToken(tokens, text.slice(cursor, tickStart));
    tokens.push({ type: 'code', value: text.slice(tickStart + 1, tickEnd) });
    cursor = tickEnd + 1;
  }

  return tokens;
}

/**
 * Converts inline markdown (`**strong**` with nested `` `code` ``, standalone
 * `` `code` ``, and `https://` links) into a safe token tree without raw HTML.
 */
export function tokenizeInlineMarkdown(text: string): InlineMarkdownToken[] {
  const tokens: InlineMarkdownToken[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    if (text.startsWith('**', cursor)) {
      const closeIndex = text.indexOf('**', cursor + 2);
      if (closeIndex > cursor + 2) {
        tokens.push({
          type: 'strong',
          children: tokenizeInlineCode(text.slice(cursor + 2, closeIndex)),
        });
        cursor = closeIndex + 2;
        continue;
      }
    }

    if (text[cursor] === '`') {
      const closeIndex = text.indexOf('`', cursor + 1);
      if (closeIndex > cursor + 1) {
        tokens.push({
          type: 'code',
          value: text.slice(cursor + 1, closeIndex),
        });
        cursor = closeIndex + 1;
        continue;
      }
    }

    if (text[cursor] === '[') {
      const linkMatch = HTTPS_LINK_RE.exec(text.slice(cursor));
      if (linkMatch) {
        tokens.push({
          type: 'link',
          label: linkMatch[1],
          href: linkMatch[2],
        });
        cursor += linkMatch[0].length;
        continue;
      }
    }

    pushTextToken(tokens, text[cursor]);
    cursor += 1;
  }

  return tokens;
}
