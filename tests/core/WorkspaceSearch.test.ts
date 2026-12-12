import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MAX_PER_FILE_RESULTS,
  DEFAULT_MAX_TOTAL_RESULTS,
  searchWorkspaceFiles,
} from '../../src/core/editor/WorkspaceSearch';

describe('WorkspaceSearch', () => {
  it('searches player VFS files (src/, include/, Makefile) and excludes system headers and verify_* files', () => {
    const files = [
      {
        path: 'src/main.c',
        content: 'int main(void) {\n  gpio_write(1, 1);\n  return 0;\n}\n',
      },
      {
        path: 'include/hal.h',
        content: 'void gpio_write(int pin, int val);\n',
      },
      {
        path: 'Makefile',
        content: 'TARGET = firmware.elf\n# gpio_write helper\n',
      },
      {
        path: 'system/include/mcu.h',
        content: 'void gpio_write(int pin, int val);\n',
      },
      {
        path: 'system/verify_stage1.c',
        content: 'void test(void) { gpio_write(1, 1); }\n',
      },
      {
        path: 'verify_internal.c',
        content: 'void verify(void) { gpio_write(1, 1); }\n',
      },
    ];

    const result = searchWorkspaceFiles(files, {
      query: 'gpio_write',
      isCaseSensitive: false,
      isWholeWord: false,
      isRegex: false,
    });

    expect(result.error).toBeNull();
    expect(result.truncated).toBe(false);
    expect(result.totalResults).toBe(3);
    expect(result.fileCount).toBe(3);
    expect(result.groups.map((g) => g.file)).toEqual([
      'include/hal.h',
      'Makefile',
      'src/main.c',
    ]);
    expect(result.groups[2].matches[0]).toEqual({
      file: 'src/main.c',
      line: 2,
      column: 3,
      lineText: '  gpio_write(1, 1);',
      matchStart: 2,
      matchEnd: 12,
    });
  });

  it('supports case-sensitive (Aa) and whole-word (\\b) toggles and multiple matches per line', () => {
    const files = [
      {
        path: 'src/main.c',
        content: 'int pin = 0;\nint PIN = 1;\nint pin_count = pin + pin;\n',
      },
    ];

    const caseSensitive = searchWorkspaceFiles(files, {
      query: 'pin',
      isCaseSensitive: true,
      isWholeWord: false,
      isRegex: false,
    });
    expect(caseSensitive.totalResults).toBe(4);
    expect(caseSensitive.groups[0].matches.map((m) => `${m.line}:${m.column}`)).toEqual([
      '1:5',
      '3:5',
      '3:17',
      '3:23',
    ]);

    const wholeWord = searchWorkspaceFiles(files, {
      query: 'pin',
      isCaseSensitive: true,
      isWholeWord: true,
      isRegex: false,
    });
    expect(wholeWord.totalResults).toBe(3);
    expect(wholeWord.groups[0].matches.map((m) => `${m.line}:${m.column}`)).toEqual([
      '1:5',
      '3:17',
      '3:23',
    ]);
  });

  it('supports regex (.*) search, handles invalid regex safely without throwing, and avoids zero-length infinite loops', () => {
    const files = [
      {
        path: 'src/main.c',
        content: 'GPIO_OUT = 1;\nGPIO_DIR = 2;\n',
      },
    ];

    const validRegex = searchWorkspaceFiles(files, {
      query: 'GPIO_(OUT|DIR)',
      isCaseSensitive: true,
      isWholeWord: false,
      isRegex: true,
    });
    expect(validRegex.error).toBeNull();
    expect(validRegex.totalResults).toBe(2);

    const invalidRegex = searchWorkspaceFiles(files, {
      query: '[unclosed',
      isCaseSensitive: false,
      isWholeWord: false,
      isRegex: true,
    });
    expect(invalidRegex.error).toBeTruthy();
    expect(invalidRegex.totalResults).toBe(0);
    expect(invalidRegex.groups).toEqual([]);

    const zeroLengthRegex = searchWorkspaceFiles(files, {
      query: 'a*',
      isCaseSensitive: false,
      isWholeWord: false,
      isRegex: true,
    });
    expect(zeroLengthRegex.error).toBeNull();
  });

  it('enforces per-file (100) and total (500) match caps and sets truncated flag', () => {
    const manyLines = Array.from({ length: 150 }, (_, i) => `match_token_${i}`).join('\n');
    const files = Array.from({ length: 7 }, (_, i) => ({
      path: `src/file_${i}.c`,
      content: manyLines,
    }));

    const result = searchWorkspaceFiles(files, {
      query: 'match_token',
      isCaseSensitive: false,
      isWholeWord: false,
      isRegex: false,
    });

    expect(DEFAULT_MAX_PER_FILE_RESULTS).toBe(100);
    expect(DEFAULT_MAX_TOTAL_RESULTS).toBe(500);
    expect(result.truncated).toBe(true);
    expect(result.totalResults).toBe(500);
    expect(result.fileCount).toBe(5);
    for (const group of result.groups) {
      expect(group.matches.length).toBeLessThanOrEqual(100);
    }
  });

  it('returns empty results for empty query', () => {
    const result = searchWorkspaceFiles(
      [{ path: 'src/main.c', content: 'int main(void) { return 0; }' }],
      { query: '', isCaseSensitive: false, isWholeWord: false, isRegex: false },
    );
    expect(result.error).toBeNull();
    expect(result.totalResults).toBe(0);
    expect(result.fileCount).toBe(0);
    expect(result.groups).toEqual([]);
  });

  it('includes docs/ markdown files (including nested folders) in workspace search results', () => {
    const files = [
      {
        path: 'docs/memo.md',
        content: '# Design Memo\n\nCheck CP_VOLT threshold before relay close.\n',
      },
      {
        path: 'docs/ch2/hal_notes.md',
        content: 'Pin mapping for CP_VOLT ADC channel.\n',
      },
      {
        path: 'src/main.c',
        content: 'int read_cp(void) { return 0; } // CP_VOLT\n',
      },
      {
        path: 'system/include/mcu.h',
        content: '#define CP_VOLT 0\n',
      },
    ];

    const result = searchWorkspaceFiles(files, {
      query: 'CP_VOLT',
      isCaseSensitive: true,
      isWholeWord: false,
      isRegex: false,
    });

    expect(result.error).toBeNull();
    expect(result.totalResults).toBe(3);
    expect(result.fileCount).toBe(3);
    expect(result.groups.map((g) => g.file)).toEqual([
      'docs/ch2/hal_notes.md',
      'docs/memo.md',
      'src/main.c',
    ]);
    expect(result.groups[1].matches[0]).toEqual({
      file: 'docs/memo.md',
      line: 3,
      column: 7,
      lineText: 'Check CP_VOLT threshold before relay close.',
      matchStart: 6,
      matchEnd: 13,
    });
  });
});
