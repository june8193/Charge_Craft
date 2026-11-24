// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';

describe('Multi-file Folder Tree CRUD, Secondary Tear-off Editor & Multi-file Build', () => {
  it('creates, renames, and deletes .c/.h files in folder tree, rejects overlay paths, and persists across remount', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const { unmount } = render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('floating-main-editor')).toBeInTheDocument();
    });

    // Open New File form
    fireEvent.click(screen.getByTestId('new-file-btn'));
    const input = screen.getByTestId('new-file-input');

    // Reject system/ overlay path
    fireEvent.change(input, { target: { value: 'system/crt0.s' } });
    fireEvent.click(screen.getByTestId('new-file-confirm'));
    expect(screen.getByTestId('file-tree-error')).toBeInTheDocument();

    // Create include/hal_led.h
    fireEvent.change(input, { target: { value: 'include/hal_led.h' } });
    fireEvent.click(screen.getByTestId('new-file-confirm'));

    await waitFor(() => {
      expect(screen.getByTestId('tree-file-include/hal_led.h')).toBeInTheDocument();
    });

    // Rename include/hal_led.h -> include/hal_gpio.h
    fireEvent.click(screen.getByTestId('rename-file-include/hal_led.h'));
    const renameInput = screen.getByTestId('rename-file-input');
    fireEvent.change(renameInput, { target: { value: 'include/hal_gpio.h' } });
    fireEvent.click(screen.getByTestId('rename-file-confirm'));

    await waitFor(() => {
      expect(screen.getByTestId('tree-file-include/hal_gpio.h')).toBeInTheDocument();
      expect(screen.queryByTestId('tree-file-include/hal_led.h')).not.toBeInTheDocument();
    });

    // Create src/hal_gpio.c
    fireEvent.click(screen.getByTestId('new-file-btn'));
    fireEvent.change(screen.getByTestId('new-file-input'), {
      target: { value: 'src/hal_gpio.c' },
    });
    fireEvent.click(screen.getByTestId('new-file-confirm'));

    await waitFor(() => {
      expect(screen.getByTestId('tree-file-src/hal_gpio.c')).toBeInTheDocument();
    });

    // Delete src/hal_gpio.c
    fireEvent.click(screen.getByTestId('delete-file-src/hal_gpio.c'));
    await waitFor(() => {
      expect(screen.queryByTestId('tree-file-src/hal_gpio.c')).not.toBeInTheDocument();
    });

    // Remount and verify include/hal_gpio.h persisted while src/hal_gpio.c stayed deleted
    unmount();
    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('tree-file-include/hal_gpio.h')).toBeInTheDocument();
      expect(screen.queryByTestId('tree-file-src/hal_gpio.c')).not.toBeInTheDocument();
    });
  });

  it('tears off secondary floating editor, switches files, minimizes/closes, and persists layout across remount', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      playerFiles: [
        ...initial.playerFiles,
        { path: 'include/hal_led.h', content: '#pragma once\nvoid led_on(void);\n', mtimeSeq: 2 },
      ],
    });

    const { unmount } = render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('floating-main-editor')).toBeInTheDocument();
    });

    // Tear off secondary editor
    fireEvent.click(screen.getByTestId('tear-off-editor-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('floating-secondary-editor')).toBeInTheDocument();
    });

    // Switch secondary editor to include/hal_led.h
    const select = screen.getByTestId('secondary-file-select') as HTMLSelectElement;
    fireEvent.change(select, { target: { value: 'include/hal_led.h' } });
    await waitFor(() => {
      const secWin = screen.getByTestId('floating-secondary-editor');
      expect(secWin.textContent).toContain('void led_on(void);');
    });

    // Remount and verify secondary editor stays open with include/hal_led.h
    unmount();
    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      const secWin = screen.getByTestId('floating-secondary-editor');
      expect(secWin).toBeInTheDocument();
      expect(secWin.textContent).toContain('void led_on(void);');
    });

    // Minimize and restore via launcher
    fireEvent.click(screen.getByRole('button', { name: /Minimize Secondary Editor/i }));
    expect(screen.queryByTestId('floating-secondary-editor')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Secondary Editor/i }));
    expect(screen.getByTestId('floating-secondary-editor')).toBeInTheDocument();

    // Close secondary editor
    fireEvent.click(screen.getByRole('button', { name: /Close Secondary Editor/i }));
    expect(screen.queryByTestId('floating-secondary-editor')).not.toBeInTheDocument();
  });

  it('builds multi-file workspace (src/main.c + src/hal_led.c + include/hal_led.h) via Build button', async () => {
    const bridge = createInMemoryWorkspaceBridge(new NativeCompilerToolchain());
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      playerFiles: [
        {
          path: 'include/hal_led.h',
          content: '#ifndef HAL_LED_H\n#define HAL_LED_H\nint hal_led_value(void);\n#endif\n',
          mtimeSeq: 1,
        },
        {
          path: 'src/hal_led.c',
          content: '#include "hal_led.h"\nint hal_led_value(void) { return 7; }\n',
          mtimeSeq: 2,
        },
        {
          path: 'src/main.c',
          content: '#include "hal_led.h"\nvolatile int v = 0;\nint main(void) { v = hal_led_value(); return 0; }\n',
          mtimeSeq: 3,
        },
      ],
      buildConfig: {
        compileSources: ['src/main.c', 'src/hal_led.c'],
        linkObjects: ['build/src/main.o', 'build/src/hal_led.o'],
        includeDirs: ['include'],
        defines: [],
        wall: true,
        optLevel: '-O0',
      },
    });

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('build-button')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('build-button'));
    await waitFor(() => {
      expect(screen.getByTestId('build-memory-usage')).toBeInTheDocument();
    });
  });
});
