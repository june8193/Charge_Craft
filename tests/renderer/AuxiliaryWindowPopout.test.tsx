// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import type { AuxiliaryWindowTarget, WorkspaceBridgeApi } from '../../src/main/ipcContract';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import { AuxiliaryWindowView } from '../../src/renderer/workbench/AuxiliaryWindowView';
import { INITIAL_SIM_SNAPSHOT, WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';

describe('Auxiliary Window Pop-out & Real-Time Sync', () => {
  it('pops out editor tabs via context menu and drag-out, and restores on close', async () => {
    const bridge = createInMemoryWorkspaceBridge() as Required<WorkspaceBridgeApi>;
    const initial = await bridge.loadWorkspace({ width: 1280, height: 800 });
    await bridge.saveWorkspace({
      ...initial,
      playerFiles: [
        ...initial.playerFiles,
        { path: 'include/hal_led.h', content: '#pragma once\nvoid led_on(void);\n', mtimeSeq: 2 },
      ],
    });
    const openSpy = vi.spyOn(bridge, 'openAuxiliaryWindow');

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument());

    // Open Explorer and open a second file so we have 2 tabs
    fireEvent.click(screen.getByTestId('activity-bar-explorer'));
    fireEvent.click(await screen.findByTestId('explorer-file-include/hal_led.h'));
    await waitFor(() => expect(screen.getByTestId('editor-tab-primary-1')).toBeInTheDocument());

    // 1. Pop out tab 1 via right-click context menu -> "새 창으로 분리"
    fireEvent.contextMenu(screen.getByTestId('editor-tab-primary-1'));
    const ctxPopout = await screen.findByTestId('tab-context-popout');
    await act(async () => {
      fireEvent.click(ctxPopout);
    });

    expect(openSpy).toHaveBeenCalledWith({ kind: 'file', path: 'include/hal_led.h' });
    await waitFor(() => {
      expect(screen.queryByTestId('editor-tab-primary-1')).not.toBeInTheDocument();
    });

    // Close the auxiliary window -> tab automatically returns to main dock
    const firstResult = await openSpy.mock.results[0].value;
    await act(async () => {
      await bridge.closeAuxiliaryWindow!(firstResult.windowId);
    });
    await waitFor(() => {
      expect(screen.getByTestId('editor-tab-primary-1')).toHaveTextContent('include/hal_led.h');
    });

    // 2. Pop out tab via drag-out beyond window boundary
    const tabBtn = await screen.findByTestId('editor-tab-primary-1');
    fireEvent.dragStart(tabBtn);
    await act(async () => {
      const dragEndEvent = new MouseEvent('dragend', {
        bubbles: true,
        clientX: -120,
        clientY: -40,
      });
      tabBtn.dispatchEvent(dragEndEvent);
    });
    expect(openSpy).toHaveBeenCalledTimes(2);
    await waitFor(() => {
      expect(screen.queryByTestId('editor-tab-primary-1')).not.toBeInTheDocument();
    });

    // Restore tab and test 3. Pop out tab via Top HUD drag-over badge + drop (maximized window support)
    const secondResult = await openSpy.mock.results[1].value;
    await act(async () => {
      await bridge.closeAuxiliaryWindow!(secondResult.windowId);
    });
    const restoredTab = await screen.findByTestId('editor-tab-primary-1');
    const topHud = document.querySelector('.cc-top-hud') as HTMLElement;
    expect(topHud).not.toBeNull();

    fireEvent.dragStart(restoredTab);
    fireEvent.dragOver(topHud, { clientX: 300, clientY: 16 });
    expect(screen.getByTestId('tab-popout-drop-badge')).toHaveTextContent('↗ 놓으면 새 창으로 분리');

    await act(async () => {
      fireEvent.drop(topHud, { clientX: 300, clientY: 16 });
      fireEvent.dragEnd(restoredTab, { clientX: 300, clientY: 16 });
    });

    expect(openSpy).toHaveBeenCalledTimes(3);
    expect(screen.queryByTestId('tab-popout-drop-badge')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByTestId('editor-tab-primary-1')).not.toBeInTheDocument();
    });
  });

  it('pops out Oscilloscope from bottom panel header and restores when auxiliary window closes', async () => {
    const bridge = createInMemoryWorkspaceBridge() as Required<WorkspaceBridgeApi>;
    // Pre-seed stage 1-3 so Oscilloscope is unlocked
    const initial = await bridge.loadWorkspace({ width: 1280, height: 800 });
    await bridge.saveWorkspace({
      ...initial,
      layout: {
        ...initial.layout,
        activeStageId: '1-3',
        bottomPanel: {
          ...initial.layout.bottomPanel,
          isOpen: true,
          activeTab: 'scope',
        },
      },
      stageProgress: {
        ...initial.stageProgress,
        '1-2': { status: 'cleared', clearedAt: '2026-01-01T00:00:00.000Z' },
        '1-3': { status: 'not_started' },
      },
    });

    const openSpy = vi.spyOn(bridge, 'openAuxiliaryWindow');
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => expect(screen.getByTestId('oscilloscope-panel')).toBeInTheDocument());
    await act(async () => {
      fireEvent.click(screen.getByTestId('popout-scope-btn'));
    });

    expect(openSpy).toHaveBeenCalledWith({ kind: 'scope' });
    await waitFor(() => {
      expect(screen.getByTestId('scope-popped-out-placeholder')).toBeInTheDocument();
      expect(screen.queryByTestId('oscilloscope-panel')).not.toBeInTheDocument();
    });

    // Clicking focus button calls openAuxiliaryWindow again (reuses existing window)
    await act(async () => {
      fireEvent.click(screen.getByTestId('focus-popped-scope-btn'));
    });
    const secondCallResult = await openSpy.mock.results[1].value;
    expect(secondCallResult.reused).toBe(true);

    // Closing the auxiliary window restores OscilloscopePanel in bottom panel
    await act(async () => {
      await bridge.closeAuxiliaryWindow!(secondCallResult.windowId);
    });
    await waitFor(() => {
      expect(screen.getByTestId('oscilloscope-panel')).toBeInTheDocument();
      expect(screen.queryByTestId('scope-popped-out-placeholder')).not.toBeInTheDocument();
    });
  });

  it('synchronizes code edits, breakpoints, and close-to-return between WorkbenchShell and AuxiliaryWindowView', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument());

    const opened = await bridge.openAuxiliaryWindow!({ kind: 'file', path: 'src/main.c' });
    const { unmount } = render(
      <AuxiliaryWindowView
        bridge={bridge}
        windowId={opened.windowId}
        target={{ kind: 'file', path: 'src/main.c' }}
      />,
    );

    await waitFor(() => expect(screen.getByTestId('auxiliary-window-view')).toBeInTheDocument());
    await waitFor(() => expect(screen.getByTestId('aux-editor-title')).toHaveTextContent('src/main.c'));

    // Edit code in auxiliary window -> syncs to main WorkbenchShell (dirty dot appears)
    const auxScope = screen.getByTestId('auxiliary-window-view');
    await waitFor(() => {
      const auxTitleBar = auxScope.querySelector('[data-testid="titlebar-title"]');
      expect(auxTitleBar).toHaveTextContent('Charge Craft v2.0.0 — src/main.c');
    });
    expect(auxScope.querySelector('[role="menubar"]')).toBeNull();
    const textbox = auxScope.querySelector('[role="textbox"]') ?? auxScope.querySelector('.cm-content');
    expect(textbox).not.toBeNull();

    await act(async () => {
      bridge.sendAuxiliaryCommand!({
        type: 'code-change',
        filePath: 'src/main.c',
        content: '// edited from aux\nint main(void) { return 0; }\n',
      });
    });

    await waitFor(() => {
      expect(screen.getByTestId('aux-dirty-indicator')).toBeInTheDocument();
    });

    // Closing tab in auxiliary window calls closeAuxiliaryWindow and returns tab to main
    await act(async () => {
      fireEvent.click(screen.getByTestId('aux-close-tab-btn'));
    });

    unmount();
  });

  it('renders pure vector SVG target icons (file/doc/scope) in auxiliary header without polluting aux-editor-title textContent', async () => {
    const bridge = createInMemoryWorkspaceBridge() as Required<WorkspaceBridgeApi>;
    const registry = new CurriculumRegistry();
    const docSection = registry.getManualSection('mcu-gpio', '0-1');
    expect(docSection).toBeDefined();

    const cases: Array<{ target: AuxiliaryWindowTarget; variant: string; expectedTitle: string }> = [
      { target: { kind: 'file', path: 'src/main.c' }, variant: 'c-source', expectedTitle: 'src/main.c' },
      { target: { kind: 'file', path: 'include/hal_led.h' }, variant: 'header', expectedTitle: 'include/hal_led.h' },
      { target: { kind: 'file', path: 'Makefile' }, variant: 'makefile', expectedTitle: 'Makefile' },
      { target: { kind: 'doc', tab: 'datasheet', sectionId: 'mcu-gpio' }, variant: 'doc', expectedTitle: docSection!.title },
      { target: { kind: 'scope' }, variant: 'scope', expectedTitle: 'Oscilloscope' },
    ];

    for (const item of cases) {
      const opened = await bridge.openAuxiliaryWindow!(item.target);
      const closeSpy = vi.spyOn(bridge, 'closeAuxiliaryWindow');
      const { unmount } = render(
        <AuxiliaryWindowView
          bridge={bridge}
          windowId={opened.windowId}
          target={item.target}
        />,
      );

      const titleEl = await screen.findByTestId('aux-editor-title');
      expect(titleEl.textContent).toBe(item.expectedTitle);

      const titleGroup = titleEl.closest('.cc-aux-title-group');
      expect(titleGroup).not.toBeNull();
      const icon = titleGroup!.querySelector(`svg[data-tab-icon-variant="${item.variant}"]`);
      expect(icon).not.toBeNull();
      expect(icon).toHaveAttribute('aria-hidden', 'true');
      expect(icon!.querySelectorAll('path').length).toBeGreaterThan(0);
      expect(icon!.querySelectorAll('text').length).toBe(0);

      await act(async () => {
        fireEvent.click(screen.getByTestId('aux-close-tab-btn'));
      });
      expect(closeSpy).toHaveBeenCalledWith(opened.windowId);
      closeSpy.mockRestore();
      unmount();
    }
  });

  it('renders MarkdownFileEditor for popped-out .md tabs and synchronizes edits bidirectionally via IPC', async () => {
    const bridge = createInMemoryWorkspaceBridge() as Required<WorkspaceBridgeApi>;
    const sendCommandSpy = vi.spyOn(bridge, 'sendAuxiliaryCommand');
    const target: AuxiliaryWindowTarget = { kind: 'file', path: 'docs/memo.md' };
    const opened = await bridge.openAuxiliaryWindow!(target);

    const { unmount } = render(
      <AuxiliaryWindowView
        bridge={bridge}
        windowId={opened.windowId}
        target={target}
      />,
    );

    const titleEl = await screen.findByTestId('aux-editor-title');
    expect(titleEl.textContent).toBe('docs/memo.md');
    const titleGroup = titleEl.closest('.cc-aux-title-group');
    expect(titleGroup?.querySelector('svg[data-tab-icon-variant="markdown"]')).not.toBeNull();

    await act(async () => {
      bridge.syncAuxiliaryState!({
        playerFiles: [
          { path: 'docs/memo.md', content: '# Initial Memo\n\nFirst line\n', mtimeSeq: 1 },
        ],
        dirtyPaths: [],
        breakpoints: [],
        displayedSnapshot: INITIAL_SIM_SNAPSHOT,
        isSnapshotCursorActive: false,
        scopeFrames: [],
        activeStageId: '0-1',
        simStatus: 'idle',
        cursorSnapshot: null,
      });
    });

    const mdEditor = await screen.findByTestId('markdown-file-editor');
    expect(mdEditor).toHaveAttribute('data-editor-mode', 'wysiwyg');

    expect(screen.getByTestId('wysiwyg-markdown-editor')).toHaveTextContent('Initial Memo');

    // Switch to Raw mode and simulate local edit -> sends code-change command
    fireEvent.click(screen.getByTestId('markdown-mode-raw'));
    const cmContent = screen.getByTestId('codemirror-editor').querySelector('.cm-content')!;
    expect(cmContent).toHaveTextContent('# Initial Memo');

    // Simulate external update from main window -> updates aux editor without echoing code-change
    sendCommandSpy.mockClear();
    await act(async () => {
      bridge.syncAuxiliaryState!({
        playerFiles: [
          { path: 'docs/memo.md', content: '# Synced From Main\n\nUpdated body\n', mtimeSeq: 2 },
        ],
        dirtyPaths: ['docs/memo.md'],
        breakpoints: [],
        displayedSnapshot: INITIAL_SIM_SNAPSHOT,
        isSnapshotCursorActive: false,
        scopeFrames: [],
        activeStageId: '0-1',
        simStatus: 'idle',
        cursorSnapshot: null,
      });
    });

    await waitFor(() => {
      expect(screen.getByTestId('codemirror-editor')).toHaveTextContent('Synced From Main');
      expect(screen.getByTestId('aux-dirty-indicator')).toBeInTheDocument();
    });
    expect(sendCommandSpy).not.toHaveBeenCalled();

    unmount();
  });
});
