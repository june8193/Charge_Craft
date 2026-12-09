import { describe, expect, it } from 'vitest';
import { WorkspaceSymbolIndexer } from '../../src/core/editor/CSymbolIndexer';
import {
  resolveWorkspaceCompletions,
  type WorkspaceCompletionContext,
} from '../../src/core/editor/WorkspaceAutocomplete';

function makeContext(
  content: string,
  offset: number,
  explicit = false,
): WorkspaceCompletionContext {
  const lineStart = content.lastIndexOf('\n', Math.max(0, offset - 1)) + 1;
  const lineEndIdx = content.indexOf('\n', offset);
  const lineEnd = lineEndIdx === -1 ? content.length : lineEndIdx;
  return {
    content,
    offset,
    explicit,
    lineText: content.slice(lineStart, lineEnd),
    lineFrom: lineStart,
  };
}

describe('WorkspaceAutocomplete — C workspace symbols', () => {
  const indexer = new WorkspaceSymbolIndexer();
  const playerFiles = [
    {
      path: 'include/gpio.h',
      content: [
        '#ifndef GPIO_H',
        '#define GPIO_H',
        '#define GPIO_PIN_LED 1',
        'typedef struct { int pin; } GpioConfig;',
        'enum GpioMode { GPIO_INPUT = 0, GPIO_OUTPUT = 1 };',
        'extern int g_gpio_ready;',
        'void gpio_init(int pin);',
        '#endif',
      ].join('\n'),
    },
    {
      path: 'src/gpio.c',
      content: [
        '#include "gpio.h"',
        'int g_gpio_ready = 1;',
        'static void gpio_internal_helper(void) {}',
        '/// Initializes a GPIO pin.',
        'void gpio_init(int pin) {',
        '  (void)pin;',
        '}',
      ].join('\n'),
    },
    {
      path: 'src/main.c',
      content: [
        '#include "gpio.h"',
        '#include <mcu.h>',
        'static int local_counter = 0;',
        'int main(void) {',
        '  gpio_',
        '  return 0;',
        '}',
      ].join('\n'),
    },
  ];
  const publicSystemHeaders: Record<string, string> = {
    'system/include/mcu.h': [
      '#define MCU_CLOCK_HZ 10000000U',
      'void mcu_delay_ms(unsigned int ms);',
    ].join('\n'),
  };
  const index = indexer.indexWorkspace(playerFiles, publicSystemHeaders);
  const options = {
    index,
    includeDirs: ['include'],
    playerFilePaths: playerFiles.map((f) => f.path),
    publicSystemHeaders,
  };

  it('suggests deduplicated workspace and public system header symbols with definition priority, signature detail, kind, and file', () => {
    const content = 'int main(void) {\n  gpio_\n}';
    const offset = content.indexOf('gpio_') + 'gpio_'.length;
    const result = resolveWorkspaceCompletions('src/main.c', makeContext(content, offset), options);

    expect(result).not.toBeNull();
    expect(result!.from).toBe(content.indexOf('gpio_'));
    expect(result!.to).toBe(offset);

    const labels = result!.options.map((o) => o.label);
    // Deduplicated: gpio_init and g_gpio_ready appear once each even though declared in .h and defined in .c
    expect(labels.filter((l) => l === 'gpio_init')).toHaveLength(1);
    expect(labels.filter((l) => l === 'g_gpio_ready')).toHaveLength(1);

    const gpioInit = result!.options.find((o) => o.label === 'gpio_init')!;
    expect(gpioInit.type).toBe('function');
    expect(gpioInit.detail).toContain('void gpio_init(int pin)');
    expect(gpioInit.detail).toContain('src/gpio.c');
    expect(gpioInit.info).toContain('Initializes a GPIO pin.');

    const gReady = result!.options.find((o) => o.label === 'g_gpio_ready')!;
    expect(gReady.type).toBe('variable');
    expect(gReady.detail).toContain('src/gpio.c');

    // Public system header symbols are included
    const mcuDelay = result!.options.find((o) => o.label === 'mcu_delay_ms');
    expect(mcuDelay).toBeDefined();
    expect(mcuDelay!.type).toBe('function');
    expect(mcuDelay!.detail).toContain('system/include/mcu.h');

    const mcuClock = result!.options.find((o) => o.label === 'MCU_CLOCK_HZ');
    expect(mcuClock).toBeDefined();
    expect(mcuClock!.type).toBe('constant');

    // Types, enums, enum members, macros
    expect(result!.options.find((o) => o.label === 'GpioConfig')?.type).toBe('type');
    expect(result!.options.find((o) => o.label === 'GpioMode')?.type).toBe('enum');
    expect(result!.options.find((o) => o.label === 'GPIO_OUTPUT')?.type).toBe('constant');
    expect(result!.options.find((o) => o.label === 'GPIO_PIN_LED')?.type).toBe('constant');

    // Static symbol from current file is included, static symbol from another file is excluded
    expect(labels).toContain('local_counter');
    expect(labels).not.toContain('gpio_internal_helper');
  });

  it('returns null inside comments and string literals, and requires prefix unless explicit', () => {
    const commentCode = 'int main(void) {\n  // gpio_\n  return 0;\n}';
    const commentOffset = commentCode.indexOf('gpio_') + 'gpio_'.length;
    expect(
      resolveWorkspaceCompletions('src/main.c', makeContext(commentCode, commentOffset), options),
    ).toBeNull();

    const strCode = 'const char *s = "gpio_";';
    const strOffset = strCode.indexOf('gpio_') + 'gpio_'.length;
    expect(
      resolveWorkspaceCompletions('src/main.c', makeContext(strCode, strOffset), options),
    ).toBeNull();

    const emptyCode = 'int main(void) {\n  \n}';
    const emptyOffset = emptyCode.indexOf('\n  \n') + 3;
    expect(
      resolveWorkspaceCompletions('src/main.c', makeContext(emptyCode, emptyOffset, false), options),
    ).toBeNull();
    const explicitResult = resolveWorkspaceCompletions(
      'src/main.c',
      makeContext(emptyCode, emptyOffset, true),
      options,
    );
    expect(explicitResult).not.toBeNull();
    expect(explicitResult!.from).toBe(emptyOffset);
    expect(explicitResult!.options.length).toBeGreaterThan(0);
  });
});

describe('WorkspaceAutocomplete — #include header names', () => {
  const indexer = new WorkspaceSymbolIndexer();
  const playerFiles = [
    { path: 'include/gpio.h', content: '#pragma once\n' },
    { path: 'include/hal/pwm.h', content: '#pragma once\n' },
    { path: 'src/local.h', content: '#pragma once\n' },
    { path: 'src/main.c', content: '' },
    { path: 'src/gpio.c', content: '' },
  ];
  const publicSystemHeaders: Record<string, string> = {
    'system/include/mcu.h': '#pragma once\n',
    'system/include/stdint.h': '#pragma once\n',
    'system/verify_1_1.h': '#pragma once\n',
  };
  const index = indexer.indexWorkspace(playerFiles, publicSystemHeaders);
  const options = {
    index,
    includeDirs: ['include'],
    playerFilePaths: playerFiles.map((f) => f.path),
    publicSystemHeaders,
  };

  it('suggests project headers and public system headers for #include "..." with project headers prioritized', () => {
    const content = '#include "gp\nint main(void) { return 0; }';
    const offset = '#include "gp'.length;
    const result = resolveWorkspaceCompletions('src/main.c', makeContext(content, offset), options);

    expect(result).not.toBeNull();
    expect(result!.from).toBe('#include "'.length);
    expect(result!.to).toBe(offset);

    const labels = result!.options.map((o) => o.label);
    expect(labels).toContain('gpio.h');
    expect(labels).toContain('hal/pwm.h');
    expect(labels).toContain('local.h');
    expect(labels).toContain('mcu.h');
    expect(labels).toContain('stdint.h');
    expect(labels).not.toContain('verify_1_1.h');
    expect(labels).not.toContain('gpio.c');
    expect(labels).not.toContain('main.c');

    const gpioOpt = result!.options.find((o) => o.label === 'gpio.h')!;
    const mcuOpt = result!.options.find((o) => o.label === 'mcu.h')!;
    expect((gpioOpt.boost ?? 0) > (mcuOpt.boost ?? 0)).toBe(true);
    expect(gpioOpt.detail).toContain('include/gpio.h');
    expect(mcuOpt.detail).toContain('system/include/mcu.h');
  });

  it('suggests public system headers and project headers for #include <...> even with empty prefix, prioritizing system headers', () => {
    const content = '#include <';
    const offset = content.length;
    const result = resolveWorkspaceCompletions('src/main.c', makeContext(content, offset), options);

    expect(result).not.toBeNull();
    expect(result!.from).toBe(offset);
    expect(result!.to).toBe(offset);

    const labels = result!.options.map((o) => o.label);
    expect(labels).toContain('mcu.h');
    expect(labels).toContain('stdint.h');
    expect(labels).toContain('gpio.h');

    const mcuOpt = result!.options.find((o) => o.label === 'mcu.h')!;
    const gpioOpt = result!.options.find((o) => o.label === 'gpio.h')!;
    expect((mcuOpt.boost ?? 0) > (gpioOpt.boost ?? 0)).toBe(true);
  });
});
