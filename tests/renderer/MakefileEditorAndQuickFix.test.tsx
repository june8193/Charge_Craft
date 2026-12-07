// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';

describe('Makefile Editor Tab Visualization & One-Click Quick Fix', () => {
  it('unlocks root Makefile on stage 3-1, visualizes Tab characters, and applies missing separator Quick Fix', async () => {
    const bridge = createInMemoryWorkspaceBridge(new NativeCompilerToolchain());
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: {
        ...initial.layout,
        activeStageId: '3-1',
      },
    });

    const { unmount } = render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('activity-bar-explorer')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('activity-bar-explorer'));

    // Makefile should be injected non-destructively and visible in Explorer without 🔒 lock
    await waitFor(() => {
      expect(screen.getByTestId('explorer-file-Makefile')).toBeInTheDocument();
    });
    expect(screen.queryByText(/🔒/)).not.toBeInTheDocument();

    // Open Makefile in editor
    fireEvent.click(screen.getByTestId('explorer-file-Makefile'));
    await waitFor(() => {
      expect(screen.getByTestId('codemirror-editor')).toHaveAttribute(
        'data-tab-visualization',
        'true',
      );
    });

    // CodeMirror should render tab visualization spans for \t characters in Makefile
    const cmHost = screen.getByTestId('codemirror-editor');
    expect(cmHost.querySelector('.cm-highlightTab')).not.toBeNull();

    // Introduce a space-indentation mistake on a recipe line in Makefile
    const snapshotWithSpaceError = await bridge.loadWorkspace({ width: 1440, height: 900 });
    const brokenMakefile = [
      'CC := clang',
      'LD := ld.lld',
      'build/firmware.elf: build/src/main.o',
      '    $(LD) -T system/linker.ld build/crt0.o build/src/main.o -o $@',
      'build/%.o: %.c',
      '\t$(CC) --target=riscv32-unknown-elf -march=rv32im -mabi=ilp32 -ffreestanding -nostdlib -g -O0 -Iinclude -c $< -o $@',
    ].join('\n');

    await bridge.saveWorkspace({
      ...snapshotWithSpaceError,
      playerFiles: [
        ...snapshotWithSpaceError.playerFiles.filter((f) => f.path !== 'Makefile'),
        { path: 'Makefile', content: brokenMakefile, mtimeSeq: 99 },
      ],
    });

    unmount();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('explorer-file-Makefile')).toBeInTheDocument();
    });

    // Trigger auto-build via Sandbox Run -> should fail with missing separator & show Quick Fix button
    fireEvent.click(screen.getByTestId('sandbox-run-btn'));

    const quickFixBtn = await screen.findByTestId('diagnostic-quickfix-0');
    expect(quickFixBtn.textContent).not.toContain('⚡');
    expect(quickFixBtn.querySelector('svg[data-icon="bolt"][aria-hidden="true"]')).not.toBeNull();
    expect(screen.getByTestId('diagnostic-card-0').textContent).toContain('missing separator');

    // Click Quick Fix -> replaces leading spaces with \t
    fireEvent.click(screen.getByTestId('diagnostic-quickfix-0'));

    await waitFor(() => {
      const editorText = screen.getByTestId('codemirror-editor').textContent ?? '';
      expect(editorText).toContain('$(LD) -T system/linker.ld');
    });

    // Run again -> auto-build should succeed!
    fireEvent.click(screen.getByTestId('sandbox-run-btn'));
    await waitFor(() => {
      expect(screen.queryByTestId('diagnostic-card-0')).not.toBeInTheDocument();
    });
  });
});
