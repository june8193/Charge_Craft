// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';
import { createWorkspaceService } from '../../src/main/workspaceService';
import { InMemoryStorage } from '../../src/core/persistence/WorkspacePersistence';
import type { WorkspaceBridgeApi } from '../../src/main/ipcContract';

function createTestBridge(): WorkspaceBridgeApi {
  const storage = new InMemoryStorage();
  const service = createWorkspaceService(storage);
  return {
    loadWorkspace: (viewport) => service.load(viewport),
    saveWorkspace: (payload) => service.save(payload),
  };
}

describe('WorkbenchShell', () => {
  it('renders fullscreen Testbed stage, Top HUD, Launcher Bar, and Floating Editor with locked slots', async () => {
    const bridge = createTestBridge();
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

  it('toggles Peek transparency, minimizes/restores, snaps left, and persists edits via bridge', async () => {
    const bridge = createTestBridge();
    const saveSpy = vi.spyOn(bridge, 'saveWorkspace');

    const { unmount } = render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('floating-main-editor')).toBeInTheDocument();
    });

    // Peek toggle
    const peekBtn = screen.getByRole('button', { name: /Peek/i });
    fireEvent.click(peekBtn);
    expect(screen.getByTestId('floating-main-editor')).toHaveAttribute('data-peek', 'true');
    fireEvent.click(peekBtn);
    expect(screen.getByTestId('floating-main-editor')).toHaveAttribute('data-peek', 'false');

    // Left snap
    const snapBtn = screen.getByRole('button', { name: /Snap Left/i });
    fireEvent.click(snapBtn);
    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalled();
    });
    expect(screen.getByTestId('floating-main-editor')).toHaveAttribute('data-snapped-left', 'true');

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
      expect(screen.getByTestId('floating-main-editor')).toHaveAttribute('data-snapped-left', 'true');
    });
  });

  it('persists src/main.c edits via bridge across remount', async () => {
    const bridge = createTestBridge();
    const { unmount } = render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('codemirror-editor')).toBeInTheDocument();
    });

    const cmContent = screen.getByTestId('codemirror-editor').querySelector('.cm-content');
    expect(cmContent).not.toBeNull();
    expect(cmContent!.textContent).toContain('gpio_init_outputs');

    // Simulate editing via CodeMirror DOM content / input or check saved content on unmount
    await bridge.saveWorkspace({
      playerFiles: [{ path: 'src/main.c', content: '// edited firmware\nint main(void) { return 1; }\n', mtimeSeq: 2 }],
      layout: (await bridge.loadWorkspace({ width: 1440, height: 900 })).layout,
      stageProgress: {},
    });

    unmount();
    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      const reloaded = screen.getByTestId('codemirror-editor').querySelector('.cm-content');
      expect(reloaded?.textContent).toContain('// edited firmware');
    });
  });
});
