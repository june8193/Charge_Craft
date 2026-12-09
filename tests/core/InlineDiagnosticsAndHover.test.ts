import { describe, expect, it } from 'vitest';
import { WorkspaceSymbolIndexer } from '../../src/core/editor/CSymbolIndexer';
import { resolveSymbolHoverInfo } from '../../src/core/editor/SymbolHover';
import { computeDiagnosticSpans } from '../../src/core/editor/InlineDiagnostics';
import type { BuildDiagnostic } from '../../src/core/build/DiagnosticsParser';

describe('SymbolHover', () => {
  it('resolves signature, kind badge, file:line, and docComment for user and public system symbols', () => {
    const indexer = new WorkspaceSymbolIndexer();
    const index = indexer.indexWorkspace(
      [
        {
          path: 'include/gpio.h',
          content: `/**
 * Configures a GPIO pin direction.
 */
void gpio_init(int pin);
`,
        },
        {
          path: 'src/gpio.c',
          content: `#include "gpio.h"

void gpio_init(int pin) {
  (void)pin;
}
`,
        },
        {
          path: 'src/main.c',
          content: `#include "gpio.h"
#include <mcu.h>

int main(void) {
  // gpio_init(1);
  gpio_init(STATUS_LED);
  return 0;
}
`,
        },
      ],
      {
        'system/include/mcu.h': `/// Status LED pin number
#define STATUS_LED 1
`,
      },
    );

    const mainCode = `#include "gpio.h"
#include <mcu.h>

int main(void) {
  // gpio_init(1);
  gpio_init(STATUS_LED);
  return 0;
}
`;

    // Inside comment -> null
    const commentOffset = mainCode.indexOf('// gpio_init') + 5;
    expect(resolveSymbolHoverInfo('src/main.c', mainCode, commentOffset, index)).toBeNull();

    // User function call -> resolves to definition in src/gpio.c:3 and inherits docComment from include/gpio.h
    const callOffset = mainCode.lastIndexOf('gpio_init') + 2;
    const fnHover = resolveSymbolHoverInfo('src/main.c', mainCode, callOffset, index);
    expect(fnHover).toEqual({
      name: 'gpio_init',
      kind: 'function',
      kindLabel: 'function',
      signature: 'void gpio_init(int pin)',
      file: 'src/gpio.c',
      line: 3,
      docComment: 'Configures a GPIO pin direction.',
    });

    // Public system header macro -> resolves to system/include/mcu.h:2
    const macroOffset = mainCode.indexOf('STATUS_LED') + 3;
    const macroHover = resolveSymbolHoverInfo('src/main.c', mainCode, macroOffset, index);
    expect(macroHover).toEqual({
      name: 'STATUS_LED',
      kind: 'macro',
      kindLabel: 'macro',
      signature: '#define STATUS_LED 1',
      file: 'system/include/mcu.h',
      line: 2,
      docComment: 'Status LED pin number',
    });
  });

  it('prefers file-local static symbols over global symbols of the same name', () => {
    const indexer = new WorkspaceSymbolIndexer();
    const index = indexer.indexWorkspace(
      [
        {
          path: 'src/a.c',
          content: `/// Local helper in a.c
static void helper(void) {}
void run_a(void) { helper(); }
`,
        },
        {
          path: 'src/b.c',
          content: `/// Global helper in b.c
void helper(void) {}
`,
        },
      ],
      {},
    );

    const aCode = `/// Local helper in a.c
static void helper(void) {}
void run_a(void) { helper(); }
`;
    const offset = aCode.lastIndexOf('helper') + 2;
    const hover = resolveSymbolHoverInfo('src/a.c', aCode, offset, index);
    expect(hover?.file).toBe('src/a.c');
    expect(hover?.docComment).toBe('Local helper in a.c');
  });
});

describe('InlineDiagnostics', () => {
  it('computes identifier-expanded spans for column diagnostics and trimmed-line spans when column is null', () => {
    const code = `int main(void) {\n  unknown_fn();\n  return 0\n}\n`;
    const diagnostics: BuildDiagnostic[] = [
      {
        stage: 'compile',
        stageLabel: '컴파일',
        severity: 'error',
        message: "use of undeclared identifier 'unknown_fn'",
        explanation: 'ignored',
        file: 'src/main.c',
        line: 2,
        column: 3,
        manualSectionId: 'c-syntax',
      },
      {
        stage: 'compile',
        stageLabel: '컴파일',
        severity: 'warning',
        message: 'missing semicolon',
        explanation: 'ignored',
        file: 'src/main.c',
        line: 3,
        column: null,
        manualSectionId: 'c-syntax',
      },
      {
        stage: 'compile',
        stageLabel: '컴파일',
        severity: 'error',
        message: 'other file error',
        explanation: 'ignored',
        file: 'src/other.c',
        line: 1,
        column: 1,
        manualSectionId: 'c-syntax',
      },
    ];

    const spans = computeDiagnosticSpans(code, 'src/main.c', diagnostics);
    expect(spans).toHaveLength(2);
    expect(code.slice(spans[0].from, spans[0].to)).toBe('unknown_fn');
    expect(spans[0].diagnostic.severity).toBe('error');
    expect(code.slice(spans[1].from, spans[1].to)).toBe('return 0');
    expect(spans[1].diagnostic.severity).toBe('warning');
  });
});
