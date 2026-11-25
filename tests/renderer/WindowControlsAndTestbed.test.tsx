// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';

if (typeof window.PointerEvent === 'undefined') {
  class PolyfillPointerEvent extends MouseEvent {
    readonly pointerId: number;
    constructor(type: string, params: PointerEventInit = {}) {
      super(type, params);
      this.pointerId = params.pointerId ?? 0;
    }
  }
  window.PointerEvent = PolyfillPointerEvent as unknown as typeof PointerEvent;
}

describe('Floating Window Controls (Resize, Maximize, Minimize) & Floating Testbed', () => {
  it('supports 8-direction resize, maximize/restore, and double-click maximize on Main Editor', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    const editorWin = await screen.findByTestId('floating-main-editor');
    const initialWidth = parseInt(editorWin.style.width, 10);
    const initialHeight = parseInt(editorWin.style.height, 10);

    // 8 resize handles present
    for (const dir of ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']) {
      expect(editorWin.querySelector(`[data-resize-dir="${dir}"]`)).not.toBeNull();
    }

    // Southeast resize
    const seHandle = editorWin.querySelector('[data-resize-dir="se"]') as HTMLElement;
    fireEvent.pointerDown(seHandle, { pointerId: 1, clientX: 500, clientY: 500 });
    fireEvent.pointerMove(seHandle, { pointerId: 1, clientX: 560, clientY: 540 });
    fireEvent.pointerUp(seHandle, { pointerId: 1, clientX: 560, clientY: 540 });

    expect(parseInt(editorWin.style.width, 10)).toBe(initialWidth + 60);
    expect(parseInt(editorWin.style.height, 10)).toBe(initialHeight + 40);

    // Maximize & Restore button
    fireEvent.click(screen.getByRole('button', { name: /Maximize Editor/i }));
    expect(editorWin).toHaveAttribute('data-maximized', 'true');
    expect(editorWin.style.left).toBe('0px');
    expect(editorWin.style.top).toBe('44px');

    fireEvent.click(screen.getByRole('button', { name: /Restore Editor/i }));
    expect(editorWin).toHaveAttribute('data-maximized', 'false');
    expect(parseInt(editorWin.style.width, 10)).toBe(initialWidth + 60);

    // Double-click titlebar toggles maximize
    const titlebar = editorWin.querySelector('.cc-window-titlebar') as HTMLElement;
    fireEvent.doubleClick(titlebar);
    expect(editorWin).toHaveAttribute('data-maximized', 'true');
    fireEvent.doubleClick(titlebar);
    expect(editorWin).toHaveAttribute('data-maximized', 'false');
  });

  it('supports minimize/restore, maximize/restore, and resize on Floating Datasheet', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await screen.findByTestId('floating-main-editor');
    fireEvent.click(screen.getByRole('button', { name: 'Docs & Help' }));

    const dsWin = await screen.findByTestId('floating-datasheet');
    const initialWidth = parseInt(dsWin.style.width, 10);

    // Resize from West handle
    const wHandle = dsWin.querySelector('[data-resize-dir="w"]') as HTMLElement;
    fireEvent.pointerDown(wHandle, { pointerId: 2, clientX: 400, clientY: 200 });
    fireEvent.pointerMove(wHandle, { pointerId: 2, clientX: 360, clientY: 200 });
    fireEvent.pointerUp(wHandle, { pointerId: 2, clientX: 360, clientY: 200 });
    expect(parseInt(dsWin.style.width, 10)).toBe(initialWidth + 40);

    // Maximize & Restore
    fireEvent.click(screen.getByRole('button', { name: /Maximize Docs & Help/i }));
    expect(dsWin).toHaveAttribute('data-maximized', 'true');
    fireEvent.click(screen.getByRole('button', { name: /Restore Docs & Help/i }));
    expect(dsWin).toHaveAttribute('data-maximized', 'false');

    // Minimize and restore from launcher bar
    fireEvent.click(screen.getByRole('button', { name: /Minimize Docs & Help/i }));
    expect(screen.queryByTestId('floating-datasheet')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Docs & Help' }));
    expect(await screen.findByTestId('floating-datasheet')).toBeInTheDocument();
  });

  it('renders Testbed as a movable, resizable, minimizable, maximizable floating window immune to Peek', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await screen.findByTestId('testbed-stage');
    const testbedWin = await screen.findByTestId('floating-testbed');
    const initialLeft = parseInt(testbedWin.style.left, 10);
    const initialTop = parseInt(testbedWin.style.top, 10);
    const initialWidth = parseInt(testbedWin.style.width, 10);

    // Drag titlebar to move Testbed
    const titlebar = testbedWin.querySelector('.cc-window-titlebar') as HTMLElement;
    fireEvent.pointerDown(titlebar, { pointerId: 3, clientX: 700, clientY: 200 });
    fireEvent.pointerMove(titlebar, { pointerId: 3, clientX: 650, clientY: 170 });
    fireEvent.pointerUp(titlebar, { pointerId: 3, clientX: 650, clientY: 170 });

    expect(parseInt(testbedWin.style.left, 10)).toBe(initialLeft - 50);
    expect(parseInt(testbedWin.style.top, 10)).toBe(initialTop - 30);

    // Resize Testbed
    const seHandle = testbedWin.querySelector('[data-resize-dir="se"]') as HTMLElement;
    fireEvent.pointerDown(seHandle, { pointerId: 4, clientX: 800, clientY: 400 });
    fireEvent.pointerMove(seHandle, { pointerId: 4, clientX: 840, clientY: 430 });
    fireEvent.pointerUp(seHandle, { pointerId: 4, clientX: 840, clientY: 430 });
    expect(parseInt(testbedWin.style.width, 10)).toBe(initialWidth + 40);

    // Peek hides editor/datasheet, NOT Testbed
    fireEvent.click(screen.getByRole('button', { name: /Peek/i }));
    expect(screen.getByTestId('floating-main-editor')).toHaveAttribute('data-peek', 'true');
    expect(testbedWin).toHaveAttribute('data-peek', 'false');

    // Focus Testbed brings zIndex above editor
    fireEvent.pointerDown(testbedWin);
    await waitFor(() => {
      expect(Number(testbedWin.style.zIndex)).toBeGreaterThan(
        Number(screen.getByTestId('floating-main-editor').style.zIndex),
      );
    });

    // Maximize & Restore
    fireEvent.click(screen.getByRole('button', { name: /Maximize Testbed/i }));
    expect(testbedWin).toHaveAttribute('data-maximized', 'true');
    fireEvent.click(screen.getByRole('button', { name: /Restore Testbed/i }));
    expect(testbedWin).toHaveAttribute('data-maximized', 'false');

    // Minimize & Restore via launcher bar
    fireEvent.click(screen.getByRole('button', { name: /Minimize Testbed/i }));
    expect(screen.queryByTestId('floating-testbed')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Testbed' }));
    expect(await screen.findByTestId('floating-testbed')).toBeInTheDocument();
  });
});
