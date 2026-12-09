import { describe, expect, it } from 'vitest';
import { WorkspaceSymbolIndexer } from '../../src/core/editor/CSymbolIndexer';
import { findReferencesAt, findReferencesForSymbol } from '../../src/core/editor/FindReferences';

describe('FindReferences', () => {
  const playerFiles = [
    {
      path: 'include/hal_led.h',
      content: `#ifndef HAL_LED_H
#define HAL_LED_H

#define LED_PIN 1

void hal_led_on(void);
#endif
`,
      mtimeSeq: 1,
    },
    {
      path: 'src/hal_led.c',
      content: `#include "hal_led.h"

void hal_led_on(void) {
  // hal_led_on in line comment should be ignored
  /* hal_led_on in block comment
     and LED_PIN should be ignored */
  const char *msg = "hal_led_on LED_PIN";
  char ch = 'h';
  int pin = LED_PIN;
  (void)msg;
  (void)ch;
  (void)pin;
}
`,
      mtimeSeq: 1,
    },
    {
      path: 'src/main.c',
      content: `#include <mcu.h>
#include "hal_led.h"

static int helper_only(void) {
  return 1;
}

int main(void) {
  hal_led_on();
  hal_led_on();
  int x = helper_only();
  int hal_led_on_extra = 0;
  return x + hal_led_on_extra;
}
`,
      mtimeSeq: 1,
    },
  ];

  const publicSystemHeaders = {
    'system/include/mcu.h': `#ifndef MCU_H
#define MCU_H
#define GPIO_OUT (*(volatile unsigned int *)0x40000004U)
void mcu_nop(void);
#endif
`,
  };

  it('collects definition, declaration, and reference occurrences while skipping comments, strings, and partial identifier matches', () => {
    const indexer = new WorkspaceSymbolIndexer();
    const index = indexer.indexWorkspace(playerFiles, publicSystemHeaders);

    const mainContent = playerFiles[2].content;
    const callOffset = mainContent.indexOf('hal_led_on();') + 2;

    const result = findReferencesAt(mainContent, callOffset, {
      index,
      playerFiles,
      publicSystemHeaders,
    });

    expect(result).not.toBeNull();
    expect(result!.symbolName).toBe('hal_led_on');
    expect(result!.totalCount).toBe(4);

    const roles = result!.references.map((r) => ({
      file: r.file,
      line: r.line,
      role: r.role,
    }));

    expect(roles).toContainEqual({ file: 'src/hal_led.c', line: 3, role: 'definition' });
    expect(roles).toContainEqual({ file: 'include/hal_led.h', line: 6, role: 'declaration' });
    expect(roles).toContainEqual({ file: 'src/main.c', line: 9, role: 'reference' });
    expect(roles).toContainEqual({ file: 'src/main.c', line: 10, role: 'reference' });

    // Partial match `hal_led_on_extra`, comment, and string literal must not be included
    expect(result!.references.some((r) => r.lineText.includes('hal_led_on_extra'))).toBe(false);
    expect(result!.references.some((r) => r.lineText.includes('line comment'))).toBe(false);
    expect(result!.references.some((r) => r.lineText.includes('const char *msg'))).toBe(false);
  });

  it('groups references by file and provides trimmed preview text with exact match offsets', () => {
    const indexer = new WorkspaceSymbolIndexer();
    const index = indexer.indexWorkspace(playerFiles, publicSystemHeaders);

    const result = findReferencesForSymbol('LED_PIN', {
      index,
      playerFiles,
      publicSystemHeaders,
    });
    expect(result).not.toBeNull();
    expect(result!.totalCount).toBe(2);
    expect(result!.groups).toHaveLength(2);

    const defRef = result!.references.find((r) => r.role === 'definition')!;
    expect(defRef.file).toBe('include/hal_led.h');
    expect(defRef.lineText.slice(defRef.matchStart, defRef.matchEnd)).toBe('LED_PIN');

    const usageRef = result!.references.find((r) => r.role === 'reference')!;
    expect(usageRef.file).toBe('src/hal_led.c');
    expect(usageRef.lineText).toBe('int pin = LED_PIN;');
    expect(usageRef.lineText.slice(usageRef.matchStart, usageRef.matchEnd)).toBe('LED_PIN');
  });

  it('includes public system header definition/declaration when symbol is defined in system/include/*.h', () => {
    const files = [
      {
        path: 'src/main.c',
        content: `#include <mcu.h>
int main(void) {
  GPIO_OUT = 1U;
  return 0;
}
`,
        mtimeSeq: 1,
      },
    ];
    const indexer = new WorkspaceSymbolIndexer();
    const index = indexer.indexWorkspace(files, publicSystemHeaders);

    const offset = files[0].content.indexOf('GPIO_OUT') + 1;
    const result = findReferencesAt(files[0].content, offset, {
      index,
      playerFiles: files,
      publicSystemHeaders,
    });

    expect(result).not.toBeNull();
    expect(result!.totalCount).toBe(2);
    expect(result!.references).toContainEqual(
      expect.objectContaining({
        file: 'system/include/mcu.h',
        line: 3,
        role: 'definition',
      }),
    );
    expect(result!.references).toContainEqual(
      expect.objectContaining({
        file: 'src/main.c',
        line: 3,
        role: 'reference',
      }),
    );
  });

  it('returns null when cursor is inside a comment or string literal or on a C keyword', () => {
    const indexer = new WorkspaceSymbolIndexer();
    const index = indexer.indexWorkspace(playerFiles, publicSystemHeaders);

    const halC = playerFiles[1].content;
    const commentOffset = halC.indexOf('hal_led_on in line comment') + 3;
    const stringOffset = halC.indexOf('"hal_led_on LED_PIN"') + 3;

    const context = { index, playerFiles, publicSystemHeaders };
    expect(findReferencesAt(halC, commentOffset, context)).toBeNull();
    expect(findReferencesAt(halC, stringOffset, context)).toBeNull();

    const mainC = playerFiles[2].content;
    const keywordOffset = mainC.indexOf('return x') + 2;
    expect(findReferencesAt(mainC, keywordOffset, context)).toBeNull();
  });
});
