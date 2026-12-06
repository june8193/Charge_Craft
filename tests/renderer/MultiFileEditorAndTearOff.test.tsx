// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { splitEditorPane } from '../../src/core/persistence/DockedWorkbenchLayout';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';

describe('Multi-file Explorer CRUD, 2-Pane Split Editor & Multi-file Build', () => {
  it('creates, renames, and deletes .c/.h files in Explorer, rejects overlay paths, and persists across remount', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const { container, unmount } = render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('pane-workspace')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('activity-bar-explorer'));

    // Open New File form
    fireEvent.click(screen.getByTestId('explorer-new-file-btn'));
    const input = screen.getByLabelText('New file path');

    // Reject system/ overlay path
    fireEvent.change(input, { target: { value: 'system/crt0.s' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(container.querySelector('.cc-tree-error')).toBeInTheDocument();

    // Create include/hal_led.h
    fireEvent.change(input, { target: { value: 'include/hal_led.h' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    await waitFor(() => {
      expect(screen.getByTestId('explorer-file-include/hal_led.h')).toBeInTheDocument();
    });

    // Rename include/hal_led.h -> include/hal_gpio.h via context menu + basename inline input
    fireEvent.contextMenu(screen.getByTestId('explorer-file-include/hal_led.h'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Rename' }));
    const renameInput = screen.getByLabelText('Rename file path');
    expect(renameInput).toHaveValue('hal_led.h');
    fireEvent.change(renameInput, { target: { value: 'hal_gpio.h' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));

    await waitFor(() => {
      expect(screen.getByTestId('explorer-file-include/hal_gpio.h')).toBeInTheDocument();
      expect(screen.queryByTestId('explorer-file-include/hal_led.h')).not.toBeInTheDocument();
    });

    // Create src/hal_gpio.c
    fireEvent.click(screen.getByTestId('explorer-new-file-btn'));
    fireEvent.change(screen.getByLabelText('New file path'), {
      target: { value: 'src/hal_gpio.c' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    await waitFor(() => {
      expect(screen.getByTestId('explorer-file-src/hal_gpio.c')).toBeInTheDocument();
    });

    // Delete src/hal_gpio.c via context menu + custom delete confirmation modal (cancel first, then confirm)
    fireEvent.contextMenu(screen.getByTestId('explorer-file-src/hal_gpio.c'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    expect(screen.getByTestId('explorer-delete-modal')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('explorer-delete-cancel-btn'));
    expect(screen.queryByTestId('explorer-delete-modal')).not.toBeInTheDocument();
    expect(screen.getByTestId('explorer-file-src/hal_gpio.c')).toBeInTheDocument();

    fireEvent.contextMenu(screen.getByTestId('explorer-file-src/hal_gpio.c'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    fireEvent.click(screen.getByTestId('explorer-delete-confirm-btn'));
    await waitFor(() => {
      expect(screen.queryByTestId('explorer-file-src/hal_gpio.c')).not.toBeInTheDocument();
    });

    // Remount and verify include/hal_gpio.h persisted while src/hal_gpio.c stayed deleted
    unmount();
    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('explorer-file-include/hal_gpio.h')).toBeInTheDocument();
      expect(screen.queryByTestId('explorer-file-src/hal_gpio.c')).not.toBeInTheDocument();
    });
  });

  it('splits into 2-pane editor, switches files in secondary pane, persists layout across remount, and collapses on last tab close', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: splitEditorPane(initial.layout, { width: 1440, height: 900 }),
      playerFiles: [
        ...initial.playerFiles,
        { path: 'include/hal_led.h', content: '#pragma once\nvoid led_on(void);\n', mtimeSeq: 2 },
      ],
    });

    const { unmount } = render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('pane-workspace')).toBeInTheDocument();
      expect(screen.getByTestId('editor-pane-secondary')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('activity-bar-explorer'));

    // Focus secondary pane and open include/hal_led.h in it
    fireEvent.click(screen.getByTestId('editor-pane-secondary'));
    fireEvent.click(screen.getByTestId('explorer-file-include/hal_led.h'));
    await waitFor(() => {
      const secPane = screen.getByTestId('editor-pane-secondary');
      expect(secPane.textContent).toContain('void led_on(void);');
    });

    // Remount and verify secondary pane stays open with include/hal_led.h
    unmount();
    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      const secPane = screen.getByTestId('editor-pane-secondary');
      expect(secPane).toBeInTheDocument();
      expect(secPane.textContent).toContain('void led_on(void);');
    });

    // Close tabs in secondary pane until it auto-collapses
    fireEvent.click(screen.getByTestId('close-tab-secondary-1'));
    fireEvent.click(screen.getByTestId('close-tab-secondary-0'));
    await waitFor(() => {
      expect(screen.queryByTestId('editor-pane-secondary')).not.toBeInTheDocument();
    });
  });

  it('builds multi-file workspace (src/main.c + src/hal_led.c + include/hal_led.h) via Sandbox Run auto-build', async () => {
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
      expect(screen.getByTestId('sandbox-run-btn')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('sandbox-run-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('status-bar-memory')).toHaveTextContent(/Flash \d/);
    });
  });
});
