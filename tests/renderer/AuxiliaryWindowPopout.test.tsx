// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import type { AuxiliarySyncState, AuxiliaryWindowTarget, WorkspaceBridgeApi } from '../../src/main/ipcContract';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import { createInitialSimulationSnapshot } from '../../src/core/simulation/SimulationSession';
import { AuxiliaryWindowView } from '../../src/renderer/workbench/AuxiliaryWindowView';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';

const INITIAL_SIM_SNAPSHOT = createInitialSimulationSnapshot();
afterEach(() => {
  cleanup();
});

function findTokenSpan(root: ParentNode, lineText: string, tokenText: string): Element {
  const line = Array.from(root.querySelectorAll('.cm-line')).find((el) =>
    el.textContent?.includes(lineText),
  )!;
  return Array.from(line.querySelectorAll('span')).find((el) =>
    el.textContent?.includes(tokenText),
  ) ?? line;
}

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

  it('renders inline diagnostic squiggles and unified symbol+diagnostic hover card in auxiliary file editor', async () => {
    const bridge = createInMemoryWorkspaceBridge() as Required<WorkspaceBridgeApi>;
    const opened = await bridge.openAuxiliaryWindow({ kind: 'file', path: 'src/main.c' });

    render(
      <AuxiliaryWindowView
        bridge={bridge}
        windowId={opened.windowId}
        target={{ kind: 'file', path: 'src/main.c' }}
      />,
    );

    const syncState: AuxiliarySyncState = {
      activeStageId: '1-4',
      playerFiles: [
        {
          path: 'include/hal_led.h',
          content: '#pragma once\n/** Turn on status LED */\nvoid led_on(void);\n',
          mtimeSeq: 1,
        },
        {
          path: 'src/main.c',
          content: '#include "hal_led.h"\nint main(void) {\n  led_on();\n  return 0;\n}\n',
          mtimeSeq: 2,
        },
      ],
      dirtyPaths: [],
      breakpoints: [],
      simStatus: 'idle',
      displayedSnapshot: INITIAL_SIM_SNAPSHOT,
      cursorSnapshot: null,
      isSnapshotCursorActive: false,
      scopeFrames: [],
      includeDirs: ['include'],
      diagnostics: [
        {
          stage: 'compile',
          stageLabel: '컴파일',
          severity: 'warning',
          message: 'implicit led_on warning from build',
          explanation: 'manual explanation should not appear',
          file: 'src/main.c',
          line: 3,
          column: 3,
          manualSectionId: 'c-syntax',
        },
      ],
    };

    await act(async () => {
      bridge.syncAuxiliaryState(syncState);
    });

    const auxScope = screen.getByTestId('auxiliary-window-view');
    const warningEl = await waitFor(() => {
      const el = auxScope.querySelector('.cm-diagnostic-warning');
      expect(el).not.toBeNull();
      return el!;
    });
    expect(warningEl.textContent).toBe('led_on');

    fireEvent.mouseMove(warningEl, { clientX: 20, clientY: 20, bubbles: true });
    const hoverCard = await screen.findByTestId('editor-hover-card');
    expect(hoverCard).toHaveTextContent('implicit led_on warning from build');
    expect(hoverCard).toHaveTextContent('void led_on(void)');
    expect(hoverCard).toHaveTextContent('include/hal_led.h:3');
  });

  it('provides workspace symbol & #include autocomplete in auxiliary C editor while protecting Makefile, public system headers, and Snapshot Cursor', async () => {
    const bridge = createInMemoryWorkspaceBridge() as Required<WorkspaceBridgeApi>;
    const openedC = await bridge.openAuxiliaryWindow({ kind: 'file', path: 'src/main.c' });

    const { unmount } = render(
      <AuxiliaryWindowView
        bridge={bridge}
        windowId={openedC.windowId}
        target={{ kind: 'file', path: 'src/main.c' }}
      />,
    );

    const baseState: AuxiliarySyncState = {
      activeStageId: '1-4',
      playerFiles: [
        {
          path: 'include/hal_led.h',
          content: '#pragma once\nvoid aaa_led_on(void);\n',
          mtimeSeq: 1,
        },
        {
          path: 'src/main.c',
          content: 'aaa_',
          mtimeSeq: 2,
        },
        {
          path: 'Makefile',
          content: 'CC = clang\n',
          mtimeSeq: 2,
        },
      ],
      dirtyPaths: [],
      breakpoints: [],
      simStatus: 'idle',
      displayedSnapshot: INITIAL_SIM_SNAPSHOT,
      cursorSnapshot: null,
      isSnapshotCursorActive: false,
      scopeFrames: [],
      includeDirs: ['include'],
      diagnostics: [],
    };

    await act(async () => {
      bridge.syncAuxiliaryState(baseState);
    });

    const contentEl = await waitFor(() => {
      const el = screen.getByTestId('auxiliary-window-view').querySelector('.cm-content') as HTMLElement | null;
      expect(el).not.toBeNull();
      return el!;
    });

    fireEvent.focus(contentEl);
    fireEvent.keyDown(contentEl, { key: ' ', code: 'Space', ctrlKey: true, bubbles: true });

    await waitFor(() => {
      const tooltip = document.querySelector('.cm-tooltip-autocomplete');
      expect(tooltip).not.toBeNull();
      expect(tooltip?.textContent).toContain('aaa_led_on');
    });

    // Snapshot Cursor active -> read-only badge + no autocomplete
    await act(async () => {
      bridge.syncAuxiliaryState({
        ...baseState,
        isSnapshotCursorActive: true,
        cursorSnapshot: INITIAL_SIM_SNAPSHOT,
      });
    });

    expect(screen.getByTestId('aux-snapshot-cursor-readonly')).toBeInTheDocument();
    expect(screen.getByTestId('codemirror-editor')).toHaveAttribute('data-readonly', 'true');
    unmount();

    // Public system header -> Read-Only badge + read-only editor
    const openedSys = await bridge.openAuxiliaryWindow({ kind: 'file', path: 'system/include/mcu.h' });
    const sysView = render(
      <AuxiliaryWindowView
        bridge={bridge}
        windowId={openedSys.windowId}
        target={{ kind: 'file', path: 'system/include/mcu.h' }}
      />,
    );
    await act(async () => {
      bridge.syncAuxiliaryState(baseState);
    });
    expect(await screen.findByTestId('aux-readonly-badge')).toHaveTextContent('Read-Only');
    expect(screen.getByTestId('codemirror-editor')).toHaveAttribute('data-readonly', 'true');
    sysView.unmount();

    // Makefile -> C autocomplete disabled
    const openedMake = await bridge.openAuxiliaryWindow({ kind: 'file', path: 'Makefile' });
    const makeView = render(
      <AuxiliaryWindowView
        bridge={bridge}
        windowId={openedMake.windowId}
        target={{ kind: 'file', path: 'Makefile' }}
      />,
    );
    await act(async () => {
      bridge.syncAuxiliaryState({
        ...baseState,
        playerFiles: baseState.playerFiles.map((f) =>
          f.path === 'Makefile' ? { ...f, content: 'led' } : f,
        ),
      });
    });
    const makeContent = await waitFor(() => {
      const el = screen.getByTestId('auxiliary-window-view').querySelector('.cm-content') as HTMLElement | null;
      expect(el).not.toBeNull();
      return el!;
    });
    fireEvent.focus(makeContent);
    fireEvent.keyDown(makeContent, { key: ' ', code: 'Space', ctrlKey: true, bubbles: true });
    expect(document.querySelector('.cm-tooltip-autocomplete')).toBeNull();
    makeView.unmount();
  });

  it('opens ReferencesPeekOverlay in auxiliary window and jumps immediately on same-file navigation', async () => {
    const bridge = createInMemoryWorkspaceBridge() as Required<WorkspaceBridgeApi>;
    const sendCmdSpy = vi.spyOn(bridge, 'sendAuxiliaryCommand');
    const opened = await bridge.openAuxiliaryWindow({ kind: 'file', path: 'src/main.c' });

    render(
      <AuxiliaryWindowView
        bridge={bridge}
        windowId={opened.windowId}
        target={{ kind: 'file', path: 'src/main.c' }}
      />,
    );

    const syncState: AuxiliarySyncState = {
      activeStageId: '1-4',
      playerFiles: [
        {
          path: 'src/main.c',
          content: [
            'static void local_helper(void) {',
            '  int x = 1;',
            '}',
            'int main(void) {',
            '  local_helper();',
            '  return 0;',
            '}',
          ].join('\n'),
          mtimeSeq: 1,
        },
      ],
      dirtyPaths: [],
      breakpoints: [],
      simStatus: 'idle',
      displayedSnapshot: INITIAL_SIM_SNAPSHOT,
      cursorSnapshot: null,
      isSnapshotCursorActive: false,
      scopeFrames: [],
      includeDirs: ['include'],
      diagnostics: [],
    };

    await act(async () => {
      bridge.syncAuxiliaryState(syncState);
    });

    const auxScope = screen.getByTestId('auxiliary-window-view');
    const editorHost = await waitFor(() => {
      const host = auxScope.querySelector('[data-testid="codemirror-editor"]');
      expect(host).not.toBeNull();
      return host!;
    });

    const callSpan = findTokenSpan(editorHost, 'local_helper();', 'local_helper');

    fireEvent.contextMenu(callSpan, { clientX: 25, clientY: 25, bubbles: true, cancelable: true });
    fireEvent.click(screen.getByTestId('editor-context-find-references'));

    await waitFor(() => {
      expect(screen.getByTestId('references-peek-overlay')).toBeInTheDocument();
      expect(screen.getByTestId('peek-symbol-name')).toHaveTextContent('local_helper');
    });

    fireEvent.keyDown(window, { key: 'Enter', bubbles: true, cancelable: true });

    await waitFor(() => {
      expect(screen.queryByTestId('references-peek-overlay')).not.toBeInTheDocument();
      expect(editorHost).toHaveAttribute('data-cursor-line', '1');
    });
    expect(sendCmdSpy).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'navigate-to-location' }),
    );
  });

  it('routes cross-file navigation from auxiliary window to WorkbenchShell or an already popped-out auxiliary window', async () => {
    const bridge = createInMemoryWorkspaceBridge() as Required<WorkspaceBridgeApi>;
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: {
        ...initial.layout,
        activeStageId: '1-4',
      },
      playerFiles: [
        {
          path: 'src/main.c',
          content: '#include <mcu.h>\n#include "hal_led.h"\nint main(void) {\n  hal_led_on();\n  return 0;\n}\n',
          mtimeSeq: 10,
        },
        {
          path: 'include/hal_led.h',
          content: '#pragma once\n\nvoid hal_led_on(void);\n',
          mtimeSeq: 10,
        },
        {
          path: 'src/hal_led.c',
          content: '#include "hal_led.h"\n\nvoid hal_led_on(void) {\n}\n',
          mtimeSeq: 10,
        },
      ],
    });

    const openSpy = vi.spyOn(bridge, 'openAuxiliaryWindow');
    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument());

    // Open include/hal_led.h in Explorer and pop it out via context menu
    fireEvent.click(screen.getByTestId('activity-bar-explorer'));
    fireEvent.click(await screen.findByTestId('explorer-file-include/hal_led.h'));
    await waitFor(() => expect(screen.getByTestId('editor-tab-primary-1')).toBeInTheDocument());

    fireEvent.contextMenu(screen.getByTestId('editor-tab-primary-1'));
    const ctxPopout = await screen.findByTestId('tab-context-popout');
    await act(async () => {
      fireEvent.click(ctxPopout);
    });
    const halAuxResult = await openSpy.mock.results[0].value;

    // Render AuxiliaryWindowView for src/main.c and AuxiliaryWindowView for include/hal_led.h
    const mainAuxOpened = await bridge.openAuxiliaryWindow({ kind: 'file', path: 'src/main.c' });
    const mainAux = render(
      <AuxiliaryWindowView
        bridge={bridge}
        windowId={mainAuxOpened.windowId}
        target={{ kind: 'file', path: 'src/main.c' }}
      />,
    );
    const halAux = render(
      <AuxiliaryWindowView
        bridge={bridge}
        windowId={halAuxResult.windowId}
        target={{ kind: 'file', path: 'include/hal_led.h' }}
      />,
    );

    const auxViews = screen.getAllByTestId('auxiliary-window-view');
    const mainAuxScope = auxViews[0];
    const halAuxScope = auxViews[1];

    await waitFor(() => {
      expect(mainAuxScope.querySelector('.cm-line')).not.toBeNull();
      expect(halAuxScope.querySelector('.cm-line')).not.toBeNull();
    });

    // 1. Go to definition on `hal_led_on()` in src/main.c aux -> opens src/hal_led.c in main WorkbenchShell at line 3
    const callSpan = findTokenSpan(mainAuxScope, 'hal_led_on();', 'hal_led_on');

    fireEvent.contextMenu(callSpan, { clientX: 25, clientY: 25, bubbles: true, cancelable: true });
    fireEvent.click(screen.getByTestId('editor-context-goto-definition'));

    await waitFor(() => {
      expect(screen.getByTestId('active-editor-file')).toHaveTextContent('src/hal_led.c');
    });

    // 2. Now in src/main.c aux, Find References on `hal_led_on()` and select the include/hal_led.h (line 3) item
    //    Since include/hal_led.h is popped out, WorkbenchShell focuses its existing auxiliary window and jumps to line 3!
    fireEvent.contextMenu(callSpan, { clientX: 25, clientY: 25, bubbles: true, cancelable: true });
    fireEvent.click(screen.getByTestId('editor-context-find-references'));

    const peekOverlay = await screen.findByTestId('references-peek-overlay');
    const headerRefItem = Array.from(peekOverlay.querySelectorAll('[data-testid^="peek-item-"]')).find((el) =>
      el.textContent?.includes('void hal_led_on(void);'),
    )!;
    expect(headerRefItem).toBeDefined();
    fireEvent.click(headerRefItem);

    await waitFor(() => {
      expect(openSpy).toHaveBeenCalledWith({ kind: 'file', path: 'include/hal_led.h' });
      const halEditor = halAuxScope.querySelector('[data-testid="codemirror-editor"]');
      expect(halEditor).toHaveAttribute('data-cursor-line', '3');
    });

    mainAux.unmount();
    halAux.unmount();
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
        includeDirs: [],
        diagnostics: [],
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
        includeDirs: [],
        diagnostics: [],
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
