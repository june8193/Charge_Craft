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

  it('shows 3-way snap ghost preview on titlebar drag, snaps on drop, unsnaps to restoreBounds on drag, and adapts to viewport resize', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    const editorWin = await screen.findByTestId('floating-main-editor');
    const briefingWin = await screen.findByTestId('mission-briefing-panel');
    const initialEditorWidth = parseInt(editorWin.style.width, 10);
    const initialEditorHeight = parseInt(editorWin.style.height, 10);

    const editorTitlebar = editorWin.querySelector('.cc-window-titlebar') as HTMLElement;
    const vw = window.innerWidth || 1440;
    const vh = window.innerHeight || 900;
    const halfW = Math.round(vw * 0.5);
    const workH = vh - 96;

    // Drag to left edge -> shows left ghost preview -> move away hides it -> back to left & drop snaps left
    fireEvent.pointerDown(editorTitlebar, { pointerId: 31, clientX: 300, clientY: 80 });
    fireEvent.pointerMove(editorTitlebar, { pointerId: 31, clientX: 10, clientY: 300 });
    const preview = screen.getByTestId('snap-ghost-preview');
    expect(preview).toHaveAttribute('data-snap-target', 'left');
    expect(preview.style.left).toBe('0px');
    expect(preview.style.width).toBe(`${halfW}px`);

    fireEvent.pointerMove(editorTitlebar, { pointerId: 31, clientX: 400, clientY: 300 });
    expect(screen.queryByTestId('snap-ghost-preview')).not.toBeInTheDocument();

    fireEvent.pointerMove(editorTitlebar, { pointerId: 31, clientX: 10, clientY: 300 });
    expect(screen.getByTestId('snap-ghost-preview')).toHaveAttribute('data-snap-target', 'left');
    fireEvent.pointerUp(editorTitlebar, { pointerId: 31, clientX: 10, clientY: 300 });

    expect(screen.queryByTestId('snap-ghost-preview')).not.toBeInTheDocument();
    expect(editorWin).toHaveAttribute('data-snap-edge', 'left');
    expect(editorWin.style.left).toBe('0px');
    expect(editorWin.style.top).toBe('44px');
    expect(editorWin.style.width).toBe(`${halfW}px`);
    expect(editorWin.style.height).toBe(`${workH}px`);

    // Drag Briefing to right edge -> snaps right
    const briefingTitlebar = briefingWin.querySelector('.cc-window-titlebar') as HTMLElement;
    fireEvent.pointerDown(briefingTitlebar, { pointerId: 32, clientX: 700, clientY: 80 });
    fireEvent.pointerMove(briefingTitlebar, { pointerId: 32, clientX: vw - 10, clientY: 300 });
    expect(screen.getByTestId('snap-ghost-preview')).toHaveAttribute('data-snap-target', 'right');
    fireEvent.pointerUp(briefingTitlebar, { pointerId: 32, clientX: vw - 10, clientY: 300 });

    expect(briefingWin).toHaveAttribute('data-snap-edge', 'right');
    expect(briefingWin.style.left).toBe(`${halfW}px`);
    expect(briefingWin.style.width).toBe(`${vw - halfW}px`);

    // Drag snapped Main Editor away -> restores original floating size
    fireEvent.pointerDown(editorTitlebar, { pointerId: 33, clientX: 250, clientY: 60 });
    fireEvent.pointerMove(editorTitlebar, { pointerId: 33, clientX: 350, clientY: 200 });
    fireEvent.pointerUp(editorTitlebar, { pointerId: 33, clientX: 350, clientY: 200 });

    expect(editorWin).toHaveAttribute('data-snap-edge', 'none');
    expect(parseInt(editorWin.style.width, 10)).toBe(initialEditorWidth);
    expect(parseInt(editorWin.style.height, 10)).toBe(initialEditorHeight);

    // Drag Main Editor to top edge (below HUD) -> maximizes, then drag away -> restores
    fireEvent.pointerDown(editorTitlebar, { pointerId: 34, clientX: 400, clientY: 200 });
    fireEvent.pointerMove(editorTitlebar, { pointerId: 34, clientX: 400, clientY: 50 });
    expect(screen.getByTestId('snap-ghost-preview')).toHaveAttribute('data-snap-target', 'maximized');
    fireEvent.pointerUp(editorTitlebar, { pointerId: 34, clientX: 400, clientY: 50 });

    expect(editorWin).toHaveAttribute('data-maximized', 'true');
    expect(editorWin.style.width).toBe(`${vw}px`);

    fireEvent.pointerDown(editorTitlebar, { pointerId: 35, clientX: 400, clientY: 60 });
    fireEvent.pointerMove(editorTitlebar, { pointerId: 35, clientX: 420, clientY: 200 });
    fireEvent.pointerUp(editorTitlebar, { pointerId: 35, clientX: 420, clientY: 200 });
    expect(editorWin).toHaveAttribute('data-maximized', 'false');
    expect(parseInt(editorWin.style.width, 10)).toBe(initialEditorWidth);

    // Viewport resize recalculates right-snapped Briefing window
    const prevInnerWidth = window.innerWidth;
    const prevInnerHeight = window.innerHeight;
    try {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
      fireEvent(window, new Event('resize'));
      expect(briefingWin.style.left).toBe('640px');
      expect(briefingWin.style.width).toBe('640px');
      expect(briefingWin.style.height).toBe('704px');
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: prevInnerWidth });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: prevInnerHeight });
    }
  });

  it('renders draggable split divider when left and right snapped windows coexist, clamps ratio 0.3..0.7, syncs both sides, and hides when pair breaks', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    const editorWin = await screen.findByTestId('floating-main-editor');
    const briefingWin = await screen.findByTestId('mission-briefing-panel');
    const vw = window.innerWidth || 1440;

    // Initially no split divider
    expect(screen.queryByTestId('split-divider')).not.toBeInTheDocument();

    // Snap Main Editor left -> still no divider
    const editorTitlebar = editorWin.querySelector('.cc-window-titlebar') as HTMLElement;
    fireEvent.pointerDown(editorTitlebar, { pointerId: 41, clientX: 300, clientY: 80 });
    fireEvent.pointerMove(editorTitlebar, { pointerId: 41, clientX: 10, clientY: 300 });
    fireEvent.pointerUp(editorTitlebar, { pointerId: 41, clientX: 10, clientY: 300 });
    expect(screen.queryByTestId('split-divider')).not.toBeInTheDocument();

    // Snap Briefing right -> split divider appears at 50%
    const briefingTitlebar = briefingWin.querySelector('.cc-window-titlebar') as HTMLElement;
    fireEvent.pointerDown(briefingTitlebar, { pointerId: 42, clientX: 700, clientY: 80 });
    fireEvent.pointerMove(briefingTitlebar, { pointerId: 42, clientX: vw - 10, clientY: 300 });
    fireEvent.pointerUp(briefingTitlebar, { pointerId: 42, clientX: vw - 10, clientY: 300 });

    const divider = screen.getByTestId('split-divider');
    expect(divider).toBeInTheDocument();
    expect(divider.style.left).toBe(`${Math.round(vw * 0.5) - 4}px`);

    // Drag divider to 10% -> clamped to 0.3 (respecting MIN_WINDOW_WIDTH=320)
    const minLeftW = Math.max(320, Math.round(vw * 0.3));
    fireEvent.pointerDown(divider, { pointerId: 43, clientX: Math.round(vw * 0.5), clientY: 300 });
    fireEvent.pointerMove(divider, { pointerId: 43, clientX: Math.round(vw * 0.1), clientY: 300 });
    expect(editorWin.style.width).toBe(`${minLeftW}px`);
    expect(briefingWin.style.left).toBe(`${minLeftW}px`);
    expect(briefingWin.style.width).toBe(`${vw - minLeftW}px`);

    // Drag divider to 90% -> clamped to 0.7 (respecting MIN_WINDOW_WIDTH=320)
    const maxLeftW = Math.min(vw - 320, Math.round(vw * 0.7));
    fireEvent.pointerMove(divider, { pointerId: 43, clientX: Math.round(vw * 0.9), clientY: 300 });
    fireEvent.pointerUp(divider, { pointerId: 43, clientX: Math.round(vw * 0.9), clientY: 300 });
    expect(editorWin.style.width).toBe(`${maxLeftW}px`);
    expect(briefingWin.style.left).toBe(`${maxLeftW}px`);
    expect(briefingWin.style.width).toBe(`${vw - maxLeftW}px`);

    // Viewport resize preserves 0.7 splitRatio
    const prevInnerWidth = window.innerWidth;
    const prevInnerHeight = window.innerHeight;
    try {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1200 });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
      fireEvent(window, new Event('resize'));
      expect(editorWin.style.width).toBe('840px');
      expect(briefingWin.style.left).toBe('840px');
      expect(briefingWin.style.width).toBe('360px');
      expect(screen.getByTestId('split-divider').style.left).toBe('836px');
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: prevInnerWidth });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: prevInnerHeight });
      fireEvent(window, new Event('resize'));
    }

    // Minimize Briefing -> split divider disappears immediately; restore -> reappears
    fireEvent.click(screen.getByRole('button', { name: 'Minimize Briefing' }));
    expect(screen.queryByTestId('split-divider')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Briefing' }));
    expect(screen.getByTestId('split-divider')).toBeInTheDocument();

    // Manual 8-direction resize on Main Editor breaks its snap -> split divider disappears immediately
    const resizeEast = editorWin.querySelector('[data-resize-dir="e"]') as HTMLElement;
    fireEvent.pointerDown(resizeEast, { pointerId: 44, clientX: maxLeftW, clientY: 300 });
    fireEvent.pointerMove(resizeEast, { pointerId: 44, clientX: maxLeftW - 50, clientY: 300 });
    fireEvent.pointerUp(resizeEast, { pointerId: 44, clientX: maxLeftW - 50, clientY: 300 });
    expect(editorWin).toHaveAttribute('data-snap-edge', 'none');
    expect(screen.queryByTestId('split-divider')).not.toBeInTheDocument();
  });

  it('implements focus-first launcher switching across all 6 windows while preserving position, size, and snap state', async () => {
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
    await screen.findByTestId('floating-main-editor');

    // Open Secondary Editor via Tear-off, Datasheet, and Oscilloscope via launcher
    fireEvent.click(screen.getByTestId('tear-off-editor-btn'));
    await screen.findByTestId('floating-secondary-editor');

    fireEvent.click(screen.getByRole('button', { name: 'Datasheet' }));
    await screen.findByTestId('floating-datasheet');

    fireEvent.click(screen.getByRole('button', { name: 'Oscilloscope' }));
    const scopeWin = await screen.findByTestId('floating-oscilloscope');
    expect(Number(scopeWin.style.zIndex)).toBe(25);

    // Snap Briefing right so we can verify snap state & bounds are preserved across focus-first transitions
    const briefingWin = screen.getByTestId('mission-briefing-panel');
    const vw = window.innerWidth || 1440;
    const briefingTitlebar = briefingWin.querySelector('.cc-window-titlebar') as HTMLElement;
    fireEvent.pointerDown(briefingTitlebar, { pointerId: 51, clientX: 700, clientY: 80 });
    fireEvent.pointerMove(briefingTitlebar, { pointerId: 51, clientX: vw - 10, clientY: 300 });
    fireEvent.pointerUp(briefingTitlebar, { pointerId: 51, clientX: vw - 10, clientY: 300 });
    expect(briefingWin).toHaveAttribute('data-snap-edge', 'right');
    const snappedWidth = briefingWin.style.width;
    const snappedLeft = briefingWin.style.left;

    // Focus Testbed -> Briefing is now buried
    fireEvent.click(screen.getByRole('button', { name: 'Testbed' }));
    const testbedWin = screen.getByTestId('floating-testbed');
    expect(Number(testbedWin.style.zIndex)).toBe(25);
    expect(Number(briefingWin.style.zIndex)).toBeLessThan(25);

    // Helper to verify buried -> focus (not minimized), top-most -> minimize, minimized -> restore at top-most
    const assertFocusFirstCycle = async (launcherName: string, testId: string) => {
      const win = screen.getByTestId(testId);
      expect(Number(win.style.zIndex)).toBeLessThan(25);

      // 1. Buried open window: clicking launcher brings to top without minimizing
      fireEvent.click(screen.getByRole('button', { name: launcherName }));
      expect(screen.getByTestId(testId)).toBeInTheDocument();
      expect(Number(screen.getByTestId(testId).style.zIndex)).toBe(25);

      // 2. Top-most visible window: clicking launcher minimizes it
      fireEvent.click(screen.getByRole('button', { name: launcherName }));
      expect(screen.queryByTestId(testId)).not.toBeInTheDocument();

      // 3. Minimized window: clicking launcher restores it with top-most zIndex
      fireEvent.click(screen.getByRole('button', { name: launcherName }));
      const restored = await screen.findByTestId(testId);
      expect(Number(restored.style.zIndex)).toBe(25);
    };

    // Briefing (also verify snapEdge, left, and width preserved)
    await assertFocusFirstCycle('Briefing', 'mission-briefing-panel');
    const restoredBriefing = screen.getByTestId('mission-briefing-panel');
    expect(restoredBriefing).toHaveAttribute('data-snap-edge', 'right');
    expect(restoredBriefing.style.left).toBe(snappedLeft);
    expect(restoredBriefing.style.width).toBe(snappedWidth);

    // Remaining 5 windows
    await assertFocusFirstCycle('Main Editor', 'floating-main-editor');
    await assertFocusFirstCycle('Testbed', 'floating-testbed');
    await assertFocusFirstCycle('Secondary Editor', 'floating-secondary-editor');
    await assertFocusFirstCycle('Oscilloscope', 'floating-oscilloscope');
    await assertFocusFirstCycle('Datasheet', 'floating-datasheet');
  });
});
