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

async function assertStandardClosableWindowControls(options: {
  testId: string;
  windowLabel: string;
  launcherName: string;
  pointerId: number;
  dx: number;
  dy: number;
}) {
  const { testId, windowLabel, launcherName, pointerId, dx, dy } = options;
  const win = await screen.findByTestId(testId);
  const initialWidth = parseInt(win.style.width, 10);
  const initialHeight = parseInt(win.style.height, 10);

  for (const dir of ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']) {
    expect(win.querySelector(`[data-resize-dir="${dir}"]`)).not.toBeNull();
  }

  const nwHandle = win.querySelector('[data-resize-dir="nw"]') as HTMLElement;
  fireEvent.pointerDown(nwHandle, { pointerId, clientX: 500, clientY: 500 });
  fireEvent.pointerMove(nwHandle, { pointerId, clientX: 500 - dx, clientY: 500 - dy });
  fireEvent.pointerUp(nwHandle, { pointerId, clientX: 500 - dx, clientY: 500 - dy });
  expect(parseInt(win.style.width, 10)).toBe(initialWidth + dx);
  expect(parseInt(win.style.height, 10)).toBe(initialHeight + dy);

  fireEvent.click(screen.getByRole('button', { name: new RegExp(`Maximize ${windowLabel}`, 'i') }));
  expect(win).toHaveAttribute('data-maximized', 'true');
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`Restore ${windowLabel}`, 'i') }));
  expect(win).toHaveAttribute('data-maximized', 'false');

  const titlebar = win.querySelector('.cc-window-titlebar') as HTMLElement;
  fireEvent.doubleClick(titlebar);
  expect(win).toHaveAttribute('data-maximized', 'true');
  fireEvent.doubleClick(titlebar);
  expect(win).toHaveAttribute('data-maximized', 'false');

  const peekBtn = screen.getByRole('button', { name: /Peek/i });
  fireEvent.click(peekBtn);
  expect(win).toHaveAttribute('data-peek', 'true');
  fireEvent.click(peekBtn);
  expect(win).toHaveAttribute('data-peek', 'false');

  fireEvent.click(screen.getByRole('button', { name: new RegExp(`Minimize ${windowLabel}`, 'i') }));
  expect(screen.queryByTestId(testId)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: new RegExp(launcherName, 'i') }));
  expect(await screen.findByTestId(testId)).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: new RegExp(`Close ${windowLabel}`, 'i') }));
  expect(screen.queryByTestId(testId)).not.toBeInTheDocument();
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
    fireEvent.click(screen.getByRole('button', { name: 'Datasheet' }));

    const dsWin = await screen.findByTestId('floating-datasheet');
    const initialWidth = parseInt(dsWin.style.width, 10);

    // Resize from West handle
    const wHandle = dsWin.querySelector('[data-resize-dir="w"]') as HTMLElement;
    fireEvent.pointerDown(wHandle, { pointerId: 2, clientX: 400, clientY: 200 });
    fireEvent.pointerMove(wHandle, { pointerId: 2, clientX: 360, clientY: 200 });
    fireEvent.pointerUp(wHandle, { pointerId: 2, clientX: 360, clientY: 200 });
    expect(parseInt(dsWin.style.width, 10)).toBe(initialWidth + 40);

    // Maximize & Restore
    fireEvent.click(screen.getByRole('button', { name: /Maximize Datasheet/i }));
    expect(dsWin).toHaveAttribute('data-maximized', 'true');
    fireEvent.click(screen.getByRole('button', { name: /Restore Datasheet/i }));
    expect(dsWin).toHaveAttribute('data-maximized', 'false');

    // Minimize and restore from launcher bar
    fireEvent.click(screen.getByRole('button', { name: /Minimize Datasheet/i }));
    expect(screen.queryByTestId('floating-datasheet')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Datasheet' }));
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

  it('supports 8-direction resize, maximize/restore, double-click maximize, minimize, close, and Peek on Secondary Editor', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await screen.findByTestId('floating-main-editor');
    fireEvent.click(screen.getByTestId('tear-off-editor-btn'));

    await assertStandardClosableWindowControls({
      testId: 'floating-secondary-editor',
      windowLabel: 'Secondary Editor',
      launcherName: 'Secondary Editor',
      pointerId: 10,
      dx: 50,
      dy: 30,
    });
  });

  it('supports 8-direction resize, maximize/restore, double-click maximize, minimize, close, Snap Bottom, Peek, and focus on Oscilloscope', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: {
        ...initial.layout,
        activeStageId: '1-2',
      },
    });

    render(<WorkbenchShell bridge={bridge} />);
    const scopeLauncher = await screen.findByRole('button', { name: 'Oscilloscope' });
    fireEvent.click(scopeLauncher);

    const scopeWin = await screen.findByTestId('floating-oscilloscope');

    // Snap Bottom button still works and dragging unsnaps
    const snapBottomBtn = screen.getByTestId('oscilloscope-snap-bottom-btn');
    fireEvent.click(snapBottomBtn);
    expect(scopeWin).toHaveAttribute('data-snapped-bottom', 'true');
    expect(snapBottomBtn).toHaveTextContent('Unsnap');

    const titlebar = scopeWin.querySelector('.cc-window-titlebar') as HTMLElement;
    fireEvent.pointerDown(titlebar, { pointerId: 21, clientX: 500, clientY: 700 });
    fireEvent.pointerMove(titlebar, { pointerId: 21, clientX: 510, clientY: 680 });
    fireEvent.pointerUp(titlebar, { pointerId: 21, clientX: 510, clientY: 680 });
    expect(scopeWin).toHaveAttribute('data-snapped-bottom', 'false');

    // Focus Oscilloscope brings zIndex above Main Editor
    fireEvent.pointerDown(screen.getByTestId('floating-main-editor'));
    fireEvent.pointerDown(scopeWin);
    await waitFor(() => {
      expect(Number(scopeWin.style.zIndex)).toBeGreaterThan(
        Number(screen.getByTestId('floating-main-editor').style.zIndex),
      );
    });

    await assertStandardClosableWindowControls({
      testId: 'floating-oscilloscope',
      windowLabel: 'Oscilloscope',
      launcherName: '^Oscilloscope$',
      pointerId: 20,
      dx: 40,
      dy: 30,
    });
  });
});
