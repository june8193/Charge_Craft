import { describe, expect, it } from 'vitest';
import { WorkspaceSymbolIndexer } from '../../src/core/editor/CSymbolIndexer';
import {
  resolveDefinitionAt,
  resolveHoverLinkRange,
} from '../../src/core/editor/GoToDefinition';

describe('GoToDefinition', () => {
  const playerFiles = [
    {
      path: 'include/gpio.h',
      content: `#ifndef _GPIO_H
#define _GPIO_H
#define LED_PIN 1
void gpio_set(int pin);
#endif
`,
      mtimeSeq: 1,
    },
    {
      path: 'src/gpio.h',
      content: `// shadowed in src dir\n`,
      mtimeSeq: 1,
    },
    {
      path: 'src/gpio.c',
      content: `#include "gpio.h"
#include "local_helper.h"
#include <mcu.h>

static void helper(void) {}

void gpio_set(int pin) {
  helper();
}
`,
      mtimeSeq: 1,
    },
    {
      path: 'src/local_helper.h',
      content: `void local_fn(void);\n`,
      mtimeSeq: 1,
    },
    {
      path: 'src/main.c',
      content: `#include "gpio.h"
#include <mcu.h>

static void helper(void) {}

int main(void) {
  // gpio_set in comment
  const char *s = "gpio_set";
  gpio_set(LED_PIN);
  helper();
  mcu_nop();
  return 0;
}
`,
      mtimeSeq: 1,
    },
  ];

  const publicSystemHeaders = {
    'system/include/mcu.h': `#ifndef _MCU_H
#define _MCU_H
void mcu_nop(void);
#endif
`,
  };

  const indexer = new WorkspaceSymbolIndexer();
  const index = indexer.indexWorkspace(playerFiles, publicSystemHeaders);
  const options = {
    includeDirs: ['include'],
    playerFilePaths: playerFiles.map((f) => f.path),
    publicSystemHeaders,
  };

  it('resolves #include paths in order: includeDirs -> current file dir -> public system headers', () => {
    const srcGpio = playerFiles[2].content;
    // "gpio.h" exists in both include/gpio.h (includeDirs) and src/gpio.h (current dir) -> includeDirs wins
    const gpioIncOffset = srcGpio.indexOf('gpio.h');
    expect(resolveDefinitionAt('src/gpio.c', srcGpio, gpioIncOffset, index, options)).toEqual({
      kind: 'jumped',
      target: { file: 'include/gpio.h', line: 1, column: 1 },
    });

    // "local_helper.h" only exists in src/ -> current file dir resolves
    const localIncOffset = srcGpio.indexOf('local_helper.h');
    expect(resolveDefinitionAt('src/gpio.c', srcGpio, localIncOffset, index, options)).toEqual({
      kind: 'jumped',
      target: { file: 'src/local_helper.h', line: 1, column: 1 },
    });

    // <mcu.h> resolves to system/include/mcu.h
    const mcuIncOffset = srcGpio.indexOf('mcu.h');
    expect(resolveDefinitionAt('src/gpio.c', srcGpio, mcuIncOffset, index, options)).toEqual({
      kind: 'jumped',
      target: { file: 'system/include/mcu.h', line: 1, column: 1 },
    });
  });

  it('jumps from call site to .c definition, toggles from .c definition to .h declaration, and prefers current-file static', () => {
    const mainCode = playerFiles[4].content;
    const callOffset = mainCode.lastIndexOf('gpio_set(') + 2;

    // Call site -> src/gpio.c definition
    expect(resolveDefinitionAt('src/main.c', mainCode, callOffset, index, options)).toEqual({
      kind: 'jumped',
      target: { file: 'src/gpio.c', line: 7, column: 6 },
    });

    // Already on definition in src/gpio.c -> toggles to include/gpio.h declaration
    const gpioC = playerFiles[2].content;
    const defOffset = gpioC.indexOf('gpio_set(int pin)') + 2;
    expect(resolveDefinitionAt('src/gpio.c', gpioC, defOffset, index, options)).toEqual({
      kind: 'jumped',
      target: { file: 'include/gpio.h', line: 4, column: 6 },
    });

    // Static function in main.c prefers main.c's own static helper over src/gpio.c's helper
    const helperCallOffset = mainCode.indexOf('helper();') + 2;
    expect(resolveDefinitionAt('src/main.c', mainCode, helperCallOffset, index, options)).toEqual({
      kind: 'jumped',
      target: { file: 'src/main.c', line: 4, column: 13 },
    });

    // Single-definition symbol with no declaration returns no-toggle-available
    const helperDefOffset = mainCode.indexOf('helper(void)') + 2;
    expect(resolveDefinitionAt('src/main.c', mainCode, helperDefOffset, index, options)).toEqual({
      kind: 'no-toggle-available',
      symbolName: 'helper',
    });

    // System header symbol jumps to system/include/mcu.h
    const mcuCallOffset = mainCode.indexOf('mcu_nop()') + 2;
    expect(resolveDefinitionAt('src/main.c', mainCode, mcuCallOffset, index, options)).toEqual({
      kind: 'jumped',
      target: { file: 'system/include/mcu.h', line: 3, column: 6 },
    });
  });

  it('ignores comments and string literals and computes hover link ranges accurately', () => {
    const mainCode = playerFiles[4].content;
    const commentOffset = mainCode.indexOf('gpio_set in comment') + 2;
    const stringOffset = mainCode.indexOf('"gpio_set"') + 3;
    const callOffset = mainCode.lastIndexOf('gpio_set(') + 2;
    const incOffset = mainCode.indexOf('mcu.h') + 1;

    expect(resolveDefinitionAt('src/main.c', mainCode, commentOffset, index, options)).toEqual({
      kind: 'not-found',
    });
    expect(resolveDefinitionAt('src/main.c', mainCode, stringOffset, index, options)).toEqual({
      kind: 'not-found',
    });

    expect(resolveHoverLinkRange('src/main.c', mainCode, commentOffset, index, options)).toBeNull();
    expect(resolveHoverLinkRange('src/main.c', mainCode, stringOffset, index, options)).toBeNull();

    const callRange = resolveHoverLinkRange('src/main.c', mainCode, callOffset, index, options);
    expect(callRange).not.toBeNull();
    expect(mainCode.slice(callRange!.from, callRange!.to)).toBe('gpio_set');

    const incRange = resolveHoverLinkRange('src/main.c', mainCode, incOffset, index, options);
    expect(incRange).not.toBeNull();
    expect(mainCode.slice(incRange!.from, incRange!.to)).toBe('mcu.h');
  });
});
