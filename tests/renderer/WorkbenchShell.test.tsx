// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import type { WorkspaceBridgeApi } from '../../src/main/ipcContract';

describe('WorkbenchShell', () => {
  it('renders fullscreen Testbed stage, Top HUD, Launcher Bar, and Floating Editor with locked slots', async () => {
    const bridge: WorkspaceBridgeApi = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('testbed-stage')).toBeInTheDocument();
    });

    // Top HUD
    expect(screen.getByRole('button', { name: /1\. Lab & Code/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /2\. Build Pipeline/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /3\. Tech Tree & Cert/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Peek/i })).toBeInTheDocument();

    // Bottom-left Launcher Bar
    expect(screen.getByRole('button', { name: /Main Editor/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Oscilloscope/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Datasheet/i })).toBeInTheDocument();

    // Floating Editor & Folder Tree + Locked Slots
    const editorWin = screen.getByTestId('floating-main-editor');
    expect(editorWin).toBeInTheDocument();
    expect(screen.getAllByText('src/main.c').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/include\//i)).toBeInTheDocument();
    expect(screen.getByText(/\+ New File/i)).toBeInTheDocument();
    expect(screen.getByText(/Makefile/i)).toBeInTheDocument();
  });

  it('toggles Peek transparency, minimizes/restores, has no Snap Left button, and persists layout via bridge', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const saveSpy = vi.spyOn(bridge, 'saveWorkspace');

    const { unmount } = render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('floating-main-editor')).toBeInTheDocument();
    });

    // No manual Snap Left / Unsnap button in Main Editor titlebar
    expect(screen.queryByRole('button', { name: /Snap Left|Unsnap/i })).not.toBeInTheDocument();

    // Peek toggle
    const peekBtn = screen.getByRole('button', { name: /Peek/i });
    fireEvent.click(peekBtn);
    expect(screen.getByTestId('floating-main-editor')).toHaveAttribute('data-peek', 'true');
    fireEvent.click(peekBtn);
    expect(screen.getByTestId('floating-main-editor')).toHaveAttribute('data-peek', 'false');

    // Maximize and verify persistence
    fireEvent.click(screen.getByRole('button', { name: /Maximize Editor/i }));
    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalled();
    });
    expect(screen.getByTestId('floating-main-editor')).toHaveAttribute('data-maximized', 'true');

    // Minimize and restore from launcher
    const minBtn = screen.getByRole('button', { name: /Minimize Editor/i });
    fireEvent.click(minBtn);
    expect(screen.queryByTestId('floating-main-editor')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Main Editor/i }));
    expect(screen.getByTestId('floating-main-editor')).toBeInTheDocument();

    // Verify persistence across remount
    unmount();
    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('floating-main-editor')).toHaveAttribute('data-maximized', 'true');
    });
  });

  it('persists src/main.c edits via bridge across remount', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const { unmount } = render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('codemirror-editor')).toBeInTheDocument();
    });

    const cmContent = screen.getByTestId('codemirror-editor').querySelector('.cm-content');
    expect(cmContent).not.toBeNull();
    expect(cmContent!.textContent).toContain('gpio_init_outputs');

    // Simulate editing via bridge and verify monotonic mtimeSeq + persisted content
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    const initialSeq = initial.playerFiles.find((f) => f.path === 'src/main.c')?.mtimeSeq ?? 0;

    const firstSave = await bridge.saveWorkspace({
      playerFiles: [{ path: 'src/main.c', content: '// edited firmware v1\nint main(void) { return 1; }\n', mtimeSeq: initialSeq }],
      layout: initial.layout,
      stageProgress: {},
    });
    const firstSeq = firstSave.playerFiles.find((f) => f.path === 'src/main.c')?.mtimeSeq ?? 0;
    expect(firstSeq).toBeGreaterThan(initialSeq);

    const secondSave = await bridge.saveWorkspace({
      playerFiles: [{ path: 'src/main.c', content: '// edited firmware v2\nint main(void) { return 2; }\n', mtimeSeq: firstSeq }],
      layout: initial.layout,
      stageProgress: {},
    });
    const secondSeq = secondSave.playerFiles.find((f) => f.path === 'src/main.c')?.mtimeSeq ?? 0;
    expect(secondSeq).toBeGreaterThan(firstSeq);

    unmount();
    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      const reloaded = screen.getByTestId('codemirror-editor').querySelector('.cm-content');
      expect(reloaded?.textContent).toContain('// edited firmware v2');
    });
  });
});
