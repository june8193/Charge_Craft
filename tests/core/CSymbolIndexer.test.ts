import { describe, expect, it } from 'vitest';
import {
  WorkspaceSymbolIndexer,
  indexCFile,
} from '../../src/core/editor/CSymbolIndexer';

describe('CSymbolIndexer', () => {
  it('extracts function definitions, declarations, macros (including multiline), structs, unions, enums, typedefs, globals, and includes', () => {
    const headerCode = `#ifndef _GPIO_H
#define _GPIO_H

#include <stdint.h>
#include "board/pins.h"

#define PIN_COUNT 8
#define SET_BIT(reg, bit) \\
  do { \\
    (reg) |= (1U << (bit)); \\
  } while (0)

typedef unsigned int u32_t;
typedef u32_t my_u32_t;
typedef void (*irq_cb_t)(int line);

struct GpioConfig {
  u32_t dir;
  u32_t out;
};

typedef struct {
  int pin;
} PinDesc_t;

union RegWord {
  u32_t raw;
  struct {
    u32_t low;
  } parts;
};

enum PinMode {
  PIN_INPUT = 0,
  PIN_OUTPUT = 1
};

extern int g_gpio_ready;
u32_t g_typed_var = 0;

void gpio_init(int pin);

#endif
`;

    const sourceCode = `#include "gpio.h"

static int s_call_count = 0;
int g_gpio_ready = 1;

static void helper_internal(void) {
  int local_only = 42;
  (void)local_only;
}

void gpio_init(int pin) {
  int local_pin = pin;
  s_call_count += local_pin;
  helper_internal();
}
`;

    const hIndex = indexCFile('include/gpio.h', headerCode);
    const cIndex = indexCFile('src/gpio.c', sourceCode);

    // Includes
    expect(hIndex.includes).toEqual([
      expect.objectContaining({ path: 'stdint.h', isSystem: true, line: 4 }),
      expect.objectContaining({ path: 'board/pins.h', isSystem: false, line: 5 }),
    ]);
    expect(cIndex.includes).toEqual([
      expect.objectContaining({ path: 'gpio.h', isSystem: false, line: 1 }),
    ]);

    // Macros (including function-like multiline)
    const hMacros = hIndex.symbols.filter((s) => s.kind === 'macro');
    expect(hMacros.map((m) => m.name)).toEqual(
      expect.arrayContaining(['_GPIO_H', 'PIN_COUNT', 'SET_BIT']),
    );
    const setBit = hMacros.find((m) => m.name === 'SET_BIT');
    expect(setBit?.line).toBe(8);
    expect(setBit?.signature).toContain('#define SET_BIT(reg, bit)');

    // Typedefs
    const hTypedefs = hIndex.symbols.filter((s) => s.kind === 'typedef');
    expect(hTypedefs.map((t) => t.name)).toEqual(
      expect.arrayContaining(['u32_t', 'my_u32_t', 'irq_cb_t', 'PinDesc_t']),
    );

    // Struct, Union, Enum, Enum members
    expect(hIndex.symbols.find((s) => s.kind === 'struct' && s.name === 'GpioConfig')).toBeDefined();
    expect(hIndex.symbols.find((s) => s.kind === 'union' && s.name === 'RegWord')).toBeDefined();
    expect(hIndex.symbols.find((s) => s.kind === 'enum' && s.name === 'PinMode')).toBeDefined();
    expect(
      hIndex.symbols.find((s) => s.kind === 'enum_member' && s.name === 'PIN_INPUT'),
    ).toBeDefined();
    expect(
      hIndex.symbols.find((s) => s.kind === 'enum_member' && s.name === 'PIN_OUTPUT'),
    ).toBeDefined();

    // Global variables (excluding local_only / local_pin and function declaration gpio_init)
    const hVars = hIndex.symbols.filter((s) => s.kind === 'variable');
    expect(hVars.map((v) => v.name)).toEqual(['g_gpio_ready', 'g_typed_var']);

    const cVars = cIndex.symbols.filter((s) => s.kind === 'variable');
    expect(cVars.map((v) => v.name)).toEqual(['s_call_count', 'g_gpio_ready']);
    expect(cVars.find((v) => v.name === 's_call_count')?.isStatic).toBe(true);

    // Functions: declaration vs definition
    const hFn = hIndex.symbols.find((s) => s.kind === 'function' && s.name === 'gpio_init');
    expect(hFn).toMatchObject({
      name: 'gpio_init',
      kind: 'function',
      role: 'declaration',
      line: 41,
    });

    const cFns = cIndex.symbols.filter((s) => s.kind === 'function');
    expect(cFns).toEqual([
      expect.objectContaining({
        name: 'helper_internal',
        role: 'definition',
        isStatic: true,
        line: 6,
      }),
      expect.objectContaining({
        name: 'gpio_init',
        role: 'definition',
        isStatic: false,
        line: 11,
      }),
    ]);
  });

  it('indexes player .c/.h files and only public system headers (excluding verify_*, Makefile, etc.) with per-file caching', () => {
    const indexer = new WorkspaceSymbolIndexer();
    const playerFiles = [
      { path: 'src/main.c', content: 'void app_main(void) {}\n', mtimeSeq: 1 },
      { path: 'Makefile', content: 'all:\n\tclang src/main.c\n', mtimeSeq: 1 },
    ];
    const systemHeaders = {
      'system/include/mcu.h': '#ifndef _MCU_H\n#define _MCU_H\nvoid mcu_reset(void);\n#endif\n',
      'system/include/verify_harness.h': 'void verify_secret(void);\n',
      'system/crt0.S': '.global _start\n',
    };

    const first = indexer.indexWorkspace(playerFiles, systemHeaders);
    expect(first.byName.get('app_main')).toHaveLength(1);
    expect(first.byName.get('mcu_reset')).toHaveLength(1);
    expect(first.byName.get('verify_secret')).toBeUndefined();
    expect(first.files.has('Makefile')).toBe(false);
    expect(first.files.has('system/crt0.S')).toBe(false);

    const firstMainFileIndex = first.files.get('src/main.c');
    expect(firstMainFileIndex).toBeDefined();

    // Same mtimeSeq & content -> reuses exact cached FileSymbolIndex instance
    const second = indexer.indexWorkspace(playerFiles, systemHeaders);
    expect(second.files.get('src/main.c')).toBe(firstMainFileIndex);

    // Updated content -> re-indexes only the changed file
    const updatedFiles = [
      { path: 'src/main.c', content: 'void app_main_v2(void) {}\n', mtimeSeq: 2 },
      playerFiles[1],
    ];
    const third = indexer.indexWorkspace(updatedFiles, systemHeaders);
    expect(third.files.get('src/main.c')).not.toBe(firstMainFileIndex);
    expect(third.byName.get('app_main')).toBeUndefined();
    expect(third.byName.get('app_main_v2')).toHaveLength(1);
    // System header stays cached
    expect(third.files.get('system/include/mcu.h')).toBe(first.files.get('system/include/mcu.h'));
  });

  it('extracts preceding single-line and block doc comments for symbols while ignoring detached comments', () => {
    const code = `// File header comment (detached by blank line)

/**
 * Sets the output level of a GPIO pin.
 * @param pin Pin number (0-31)
 */
void gpio_write(int pin, int level);

/// LED status pin index
#define STATUS_LED 1

// Unrelated comment

// First line of helper doc
// Second line of helper doc
static void helper_fn(void) {}
`;
    const result = indexCFile('include/gpio.h', code);

    const gpioWrite = result.symbols.find((s) => s.name === 'gpio_write');
    expect(gpioWrite?.docComment).toBe(
      'Sets the output level of a GPIO pin.\n@param pin Pin number (0-31)',
    );

    const statusLed = result.symbols.find((s) => s.name === 'STATUS_LED');
    expect(statusLed?.docComment).toBe('LED status pin index');

    const helperFn = result.symbols.find((s) => s.name === 'helper_fn');
    expect(helperFn?.docComment).toBe('First line of helper doc\nSecond line of helper doc');
  });
});
