// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import { EditorView } from '@codemirror/view';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';
import { AuxiliaryWindowView } from '../../src/renderer/workbench/AuxiliaryWindowView';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import type { AppUpdateStatus, WorkspaceBridgeApi } from '../../src/main/ipcContract';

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

describe('WorkbenchShell (Docked VS Code Layout)', () => {
  it('renders docked shell without floating windows, with Top HUD panel toggles and Status Bar', async () => {
    const bridge: WorkspaceBridgeApi = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });

    // No floating window frames or legacy launcher bar
    expect(screen.queryByTestId('floating-main-editor')).not.toBeInTheDocument();
    expect(screen.queryByTestId('floating-testbed')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Tool Launcher')).not.toBeInTheDocument();

    // Top HUD mode buttons (A2 segmented control: monochrome SVG + label, no brackets/numbers) + panel toggles
    const labBtn = screen.getByRole('button', { name: 'Lab & Code' });
    const buildBtn = screen.getByRole('button', { name: 'Build Pipeline' });
    const techBtn = screen.getByRole('button', { name: 'Tech Tree & Cert' });
    expect(labBtn).toBeInTheDocument();
    expect(buildBtn).toBeDisabled();
    expect(techBtn).toBeInTheDocument();
    for (const btn of [labBtn, buildBtn, techBtn]) {
      const svg = btn.querySelector('svg[aria-hidden="true"]');
      expect(svg).not.toBeNull();
      expect(svg).toHaveAttribute('stroke-width', '1.5');
    }
    expect(buildBtn.querySelector('svg[data-icon="lock"]')).not.toBeNull();

    const toggleLeft = screen.getByTestId('hud-toggle-left');
    const toggleBottom = screen.getByTestId('hud-toggle-bottom');
    const toggleRight = screen.getByTestId('hud-toggle-right');
    expect(toggleLeft).toHaveTextContent(/^Left$/);
    expect(toggleBottom).toHaveTextContent(/^Bottom$/);
    expect(toggleRight).toHaveTextContent(/^Right$/);
    for (const toggle of [toggleLeft, toggleBottom, toggleRight]) {
      expect(toggle.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    }

    // Activity Bar monochrome SVG icons (no OS color emoji text)
    for (const testId of ['activity-bar-explorer', 'activity-bar-briefing', 'activity-bar-docs']) {
      const btn = screen.getByTestId(testId);
      expect(btn.textContent?.trim()).toBe('');
      const svg = btn.querySelector('svg[aria-hidden="true"]');
      expect(svg).not.toBeNull();
      expect(svg).toHaveAttribute('stroke-width', '1.5');
    }

    // Status Bar
    const statusBar = screen.getByTestId('workbench-status-bar');
    expect(statusBar).toBeInTheDocument();
    expect(statusBar).toHaveTextContent(/Stage 0-1/i);
    expect(statusBar).toHaveTextContent(/IDLE/i);
    expect(statusBar).toHaveTextContent(/0 errors/i);
    expect(statusBar).toHaveTextContent(/Flash --/i);
  });

  it('toggles left/bottom/right panels from Top HUD and persists across remount', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const saveSpy = vi.spyOn(bridge, 'saveWorkspace');

    const { unmount } = render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });

    // Left & Right sidebars open by default, bottom panel closed by default
    expect(screen.getByTestId('left-sidebar')).toBeInTheDocument();
    expect(screen.getByTestId('right-sidebar')).toBeInTheDocument();
    expect(screen.queryByTestId('bottom-panel')).not.toBeInTheDocument();

    // Toggle left off, bottom on, right off
    fireEvent.click(screen.getByTestId('hud-toggle-left'));
    fireEvent.click(screen.getByTestId('hud-toggle-bottom'));
    fireEvent.click(screen.getByTestId('hud-toggle-right'));

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalled();
    });
    expect(screen.queryByTestId('left-sidebar')).not.toBeInTheDocument();
    expect(screen.getByTestId('bottom-panel')).toBeInTheDocument();
    expect(screen.queryByTestId('right-sidebar')).not.toBeInTheDocument();

    // Verify persistence across remount
    unmount();
    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });
    expect(screen.queryByTestId('left-sidebar')).not.toBeInTheDocument();
    expect(screen.getByTestId('bottom-panel')).toBeInTheDocument();
    expect(screen.queryByTestId('right-sidebar')).not.toBeInTheDocument();
  });

  it('persists src/main.c edits via bridge across remount', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const { unmount } = render(<WorkbenchShell bridge={bridge} />);

    let cmContent: HTMLElement | null = null;
    await waitFor(() => {
      expect(screen.getByTestId('codemirror-editor')).toBeInTheDocument();
      cmContent = screen.getByTestId('codemirror-editor').querySelector('.cm-content');
      expect(cmContent).not.toBeNull();
    });
    expect(cmContent!.textContent).toContain('tutorial_turn_on_status_led');

    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    const initialSeq = initial.playerFiles.find((f) => f.path === 'src/main.c')?.mtimeSeq ?? 0;

    const firstSave = await bridge.saveWorkspace({
      playerFiles: [{ path: 'src/main.c', content: '// edited firmware v1\nint main(void) { return 1; }\n', mtimeSeq: initialSeq + 1 }],
      layout: initial.layout,
      stageProgress: {},
    });
    const firstSeq = firstSave.playerFiles.find((f) => f.path === 'src/main.c')?.mtimeSeq ?? 0;
    expect(firstSeq).toBe(initialSeq + 1);

    const secondSave = await bridge.saveWorkspace({
      playerFiles: [{ path: 'src/main.c', content: '// edited firmware v2\nint main(void) { return 2; }\n', mtimeSeq: firstSeq + 1 }],
      layout: initial.layout,
      stageProgress: {},
    });
    const secondSeq = secondSave.playerFiles.find((f) => f.path === 'src/main.c')?.mtimeSeq ?? 0;
    expect(secondSeq).toBe(firstSeq + 1);

    unmount();
    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      const reloaded = screen.getByTestId('codemirror-editor').querySelector('.cm-content');
      expect(reloaded?.textContent).toContain('// edited firmware v2');
    });
  });

  it('switches Activity Bar views (Explorer/Briefing/Docs), collapses/expands on active icon re-click, and manages VFS files in Explorer', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const { unmount } = render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('mission-briefing-panel')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('activity-bar-explorer'));
    await waitFor(() => {
      expect(screen.getByTestId('explorer-sidebar')).toBeInTheDocument();
    });

    // Explorer shows VFS tree and locked Makefile
    expect(screen.getByTestId('explorer-file-src/main.c')).toBeInTheDocument();
    expect(screen.getByTestId('explorer-folder-include')).toHaveTextContent('include');
    const lockedMakefile = screen.getByText('Makefile').closest('.cc-tree-locked-item');
    expect(lockedMakefile).not.toBeNull();
    expect(lockedMakefile!.querySelector('svg[data-icon="lock"][aria-hidden="true"]')).not.toBeNull();

    // Create a new file in Explorer
    fireEvent.click(screen.getByTestId('explorer-new-file-btn'));
    fireEvent.change(screen.getByLabelText('New file path'), {
      target: { value: 'src/helper.c' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByTestId('explorer-file-src/helper.c')).toBeInTheDocument();
    expect(screen.getByTestId('active-editor-file')).toHaveTextContent('src/helper.c');

    // Select src/main.c
    fireEvent.click(screen.getByTestId('explorer-file-src/main.c'));
    expect(screen.getByTestId('active-editor-file')).toHaveTextContent('src/main.c');

    // Switch to Briefing
    fireEvent.click(screen.getByTestId('activity-bar-briefing'));
    expect(screen.queryByTestId('explorer-sidebar')).not.toBeInTheDocument();
    expect(screen.getByTestId('mission-briefing-panel')).toBeInTheDocument();

    // Switch to Docs & Help
    fireEvent.click(screen.getByTestId('activity-bar-docs'));
    expect(screen.queryByTestId('mission-briefing-panel')).not.toBeInTheDocument();
    expect(screen.getByTestId('docs-sidebar-pane')).toBeInTheDocument();

    // Re-click active Docs & Help icon -> collapses left sidebar
    fireEvent.click(screen.getByTestId('activity-bar-docs'));
    expect(screen.queryByTestId('left-sidebar')).not.toBeInTheDocument();

    // Click Docs & Help icon again -> expands left sidebar back to Docs
    fireEvent.click(screen.getByTestId('activity-bar-docs'));
    expect(screen.getByTestId('left-sidebar')).toBeInTheDocument();
    expect(screen.getByTestId('docs-sidebar-pane')).toBeInTheDocument();

    // Verify persistence across remount
    unmount();
    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('docs-sidebar-pane')).toBeInTheDocument();
    });
  });

  it('places Stage Briefing exclusively in left sidebar Briefing view with stub copy, hints, and manual deep-link', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });

    // Briefing is open by default in left sidebar, not in right sidebar
    const leftSidebar = screen.getByTestId('left-sidebar');
    const briefing = screen.getByTestId('mission-briefing-panel');
    expect(leftSidebar).toContainElement(briefing);
    expect(screen.getByTestId('right-sidebar')).not.toContainElement(briefing);

    // Not rendered in Explorer view
    fireEvent.click(screen.getByTestId('activity-bar-explorer'));
    expect(screen.queryByTestId('mission-briefing-panel')).not.toBeInTheDocument();

    // Switch back to Briefing view
    fireEvent.click(screen.getByTestId('activity-bar-briefing'));
    const briefingReopened = screen.getByTestId('mission-briefing-panel');
    expect(screen.getByTestId('left-sidebar')).toContainElement(briefingReopened);

    // Goal, constraints, checklist, copy stub, hints
    expect(briefingReopened).toHaveTextContent(/미션 목표/i);
    expect(briefingReopened).toHaveTextContent(/미션 체크리스트/i);
    fireEvent.click(screen.getByTestId('copy-stub-btn'));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalled();
    });

    // Toggle hint 1
    fireEvent.click(screen.getByRole('button', { name: /힌트 1단계/i }));
    expect(briefingReopened).toHaveTextContent(/접기/i);

    // Manual deep-link switches to Docs & Help
    fireEvent.click(screen.getByRole('button', { name: /해당 매뉴얼 열기/i }));
    expect(screen.getByTestId('docs-sidebar-pane')).toBeInTheDocument();
  });

  it('renders Testbed 100% in right sidebar and collapses to / restores from right edge tab', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('right-sidebar')).toBeInTheDocument();
    });

    const rightSidebar = screen.getByTestId('right-sidebar');
    const testbed = screen.getByTestId('testbed-stage');
    expect(rightSidebar).toContainElement(testbed);
    expect(testbed).toHaveTextContent(/TESTBED \/\/ STAGE 0-1/i);
    expect(screen.getByTestId('sandbox-run-btn')).toBeInTheDocument();
    expect(screen.getByTestId('testbed-led-status')).toBeInTheDocument();
    expect(screen.getByTestId('testbed-aux-toggle')).toBeInTheDocument();

    // Collapse right sidebar via header collapse button -> shows vertical edge tab
    fireEvent.click(screen.getByTestId('right-sidebar-collapse-btn'));
    expect(screen.queryByTestId('right-sidebar')).not.toBeInTheDocument();
    const edgeTab = screen.getByTestId('right-sidebar-edge-tab');
    expect(edgeTab).toBeInTheDocument();

    // Click edge tab -> restores right sidebar
    fireEvent.click(edgeTab);
    expect(screen.getByTestId('right-sidebar')).toBeInTheDocument();
    expect(screen.queryByTestId('right-sidebar-edge-tab')).not.toBeInTheDocument();
  });

  it('resizes left and right sidebars via sash drag and resets to default width on double-click', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('left-sidebar')).toBeInTheDocument();
    });

    const leftSash = screen.getByTestId('left-sidebar-sash');
    fireEvent.pointerDown(leftSash, { pointerId: 1, clientX: 260 });
    fireEvent.pointerMove(leftSash, { pointerId: 1, clientX: 340 });
    fireEvent.pointerUp(leftSash, { pointerId: 1, clientX: 340 });
    expect(screen.getByTestId('left-sidebar')).toHaveStyle({ width: '340px' });

    fireEvent.doubleClick(leftSash);
    expect(screen.getByTestId('left-sidebar')).toHaveStyle({ width: '260px' });

    const rightSash = screen.getByTestId('right-sidebar-sash');
    fireEvent.pointerDown(rightSash, { pointerId: 2, clientX: 1100 });
    fireEvent.pointerMove(rightSash, { pointerId: 2, clientX: 1020 });
    fireEvent.pointerUp(rightSash, { pointerId: 2, clientX: 1020 });
    expect(screen.getByTestId('right-sidebar')).toHaveStyle({ width: '420px' });

    fireEvent.doubleClick(rightSash);
    expect(screen.getByTestId('right-sidebar')).toHaveStyle({ width: '340px' });
  });

  it('switches to TechTreeOverlay without breaking docked shell and updates Status Bar on build', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });

    // Switch to Tech Tree overlay and return
    fireEvent.click(screen.getByRole('button', { name: 'Tech Tree & Cert' }));
    expect(screen.getByRole('button', { name: /Lab & Code로 돌아가기/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Lab & Code로 돌아가기/i }));
    expect(screen.getByTestId('left-sidebar')).toBeInTheDocument();
    expect(screen.getByTestId('right-sidebar')).toBeInTheDocument();

    // Build with default NOOP toolchain -> opens bottom panel Diag & updates Status Bar
    fireEvent.click(screen.getByTestId('sandbox-run-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('bottom-panel')).toBeInTheDocument();
    });

    // Close bottom panel then click Status Bar diagnostics to reopen it
    fireEvent.click(screen.getByTestId('hud-toggle-bottom'));
    expect(screen.queryByTestId('bottom-panel')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('status-bar-diag'));
    expect(screen.getByTestId('bottom-panel')).toBeInTheDocument();
  });

  it('resizes bottom panel via sash drag, resets on double-click, maximizes/restores, closes, and persists', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const { unmount } = render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });

    // Open bottom panel
    fireEvent.click(screen.getByTestId('hud-toggle-bottom'));
    const bottomPanel = screen.getByTestId('bottom-panel');
    expect(bottomPanel).toHaveStyle({ height: '240px' });

    // Drag sash upward to increase height
    const bottomSash = screen.getByTestId('bottom-panel-sash');
    fireEvent.pointerDown(bottomSash, { pointerId: 3, clientY: 600 });
    fireEvent.pointerMove(bottomSash, { pointerId: 3, clientY: 500 });
    fireEvent.pointerUp(bottomSash, { pointerId: 3, clientY: 500 });
    expect(screen.getByTestId('bottom-panel')).toHaveStyle({ height: '340px' });

    // Double-click sash resets to default height (240px)
    fireEvent.doubleClick(bottomSash);
    expect(screen.getByTestId('bottom-panel')).toHaveStyle({ height: '240px' });

    // Drag again to 320px and maximize/restore
    fireEvent.pointerDown(bottomSash, { pointerId: 4, clientY: 600 });
    fireEvent.pointerMove(bottomSash, { pointerId: 4, clientY: 520 });
    fireEvent.pointerUp(bottomSash, { pointerId: 4, clientY: 520 });
    expect(screen.getByTestId('bottom-panel')).toHaveStyle({ height: '320px' });

    fireEvent.click(screen.getByTestId('bottom-panel-maximize-btn'));
    expect(screen.getByTestId('bottom-panel')).toHaveAttribute('data-maximized', 'true');

    // Remount preserves height and maximized state
    unmount();
    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('bottom-panel')).toBeInTheDocument();
    });
    expect(screen.getByTestId('bottom-panel')).toHaveAttribute('data-maximized', 'true');

    // Restore from maximized -> returns to 320px
    fireEvent.click(screen.getByTestId('bottom-panel-maximize-btn'));
    expect(screen.getByTestId('bottom-panel')).toHaveAttribute('data-maximized', 'false');
    expect(screen.getByTestId('bottom-panel')).toHaveStyle({ height: '320px' });

    // Close via header close button
    fireEvent.click(screen.getByRole('button', { name: /Close Diagnostics Drawer/i }));
    expect(screen.queryByTestId('bottom-panel')).not.toBeInTheDocument();
  });

  it('locks Oscilloscope on stage 1-1 with Diag as default tab and keeps UART0 locked before 1-3 clear', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('hud-toggle-bottom'));
    expect(screen.getByTestId('bottom-panel')).toBeInTheDocument();

    const scopeTab = screen.getByTestId('drawer-tab-scope');
    expect(scopeTab).toBeDisabled();
    expect(scopeTab).toHaveTextContent(/^Oscilloscope$/);
    expect(scopeTab.querySelector('svg[data-icon="lock"][aria-hidden="true"]')).not.toBeNull();

    const uartTab = screen.getByTestId('drawer-tab-uart0');
    expect(uartTab).toBeDisabled();
    expect(uartTab).toHaveTextContent(/^UART0$/);
    expect(uartTab.querySelector('svg[data-icon="lock"][aria-hidden="true"]')).not.toBeNull();

    // Diag is active by default
    const diagTab = screen.getByRole('button', { name: /Auto-Error \/ Diag/i });
    expect(diagTab).toHaveClass('is-active');
  });

  it('renders VS Code nested Explorer tree with CHARGE_CRAFT header, toolbar, basename rows, indent guides, and folder collapse/expand', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      playerFiles: [
        ...initial.playerFiles,
        { path: 'include/hal/board_defs.h', content: '#pragma once\n#define BOARD_REV 2\n', mtimeSeq: 2 },
        { path: 'src/hal/led.c', content: 'void led_init(void) {}\n', mtimeSeq: 3 },
      ],
    });

    const { container } = render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('activity-bar-explorer'));
    await waitFor(() => {
      expect(screen.getByTestId('explorer-file-include/hal/board_defs.h')).toBeInTheDocument();
    });

    // Section header CHARGE_CRAFT and toolbar buttons
    const sectionHeader = screen.getByTestId('explorer-section-header');
    expect(sectionHeader).toHaveTextContent('CHARGE_CRAFT');
    expect(screen.getByTestId('explorer-new-file-btn')).toBeInTheDocument();
    expect(screen.getByTestId('explorer-new-folder-btn')).toBeInTheDocument();
    expect(screen.getByTestId('explorer-collapse-all-btn')).toBeInTheDocument();

    // Basename only on file rows (not full path) + SVG icons + indent guides
    const boardDefsBtn = screen.getByTestId('explorer-file-include/hal/board_defs.h');
    expect(boardDefsBtn).toHaveTextContent('board_defs.h');
    expect(boardDefsBtn.textContent).not.toContain('include/hal/');
    expect(boardDefsBtn.querySelector('svg.cc-tree-icon')).not.toBeNull();
    const boardDefsRow = boardDefsBtn.closest('[role="treeitem"]');
    expect(boardDefsRow?.querySelectorAll('.cc-tree-indent-guide').length).toBe(2);

    // Ordering: include -> include/hal -> board_defs.h -> src -> src/hal -> led.c -> main.c -> locked Makefile
    const treeItems = Array.from(container.querySelectorAll('[role="treeitem"]')).map((el) =>
      el.getAttribute('data-explorer-path'),
    );
    expect(treeItems).toEqual([
      'include',
      'include/hal',
      'include/hal/board_defs.h',
      'src',
      'src/hal',
      'src/hal/led.c',
      'src/main.c',
      'Makefile',
    ]);

    // Toggle folder collapse/expand
    const srcHalFolder = screen.getByTestId('explorer-folder-src/hal');
    expect(srcHalFolder).toHaveTextContent('▾');
    fireEvent.click(srcHalFolder);
    expect(screen.queryByTestId('explorer-file-src/hal/led.c')).not.toBeInTheDocument();
    expect(screen.getByTestId('explorer-folder-src/hal')).toHaveTextContent('▸');

    fireEvent.click(screen.getByTestId('explorer-folder-src/hal'));
    expect(screen.getByTestId('explorer-file-src/hal/led.c')).toBeInTheDocument();

    // Collapse All collapses all open folders
    fireEvent.click(screen.getByTestId('explorer-collapse-all-btn'));
    expect(screen.queryByTestId('explorer-file-include/hal/board_defs.h')).not.toBeInTheDocument();
    expect(screen.queryByTestId('explorer-file-src/main.c')).not.toBeInTheDocument();

    // Re-expand include -> include/hal and select file
    fireEvent.click(screen.getByTestId('explorer-folder-include'));
    fireEvent.click(screen.getByTestId('explorer-folder-include/hal'));
    fireEvent.click(screen.getByTestId('explorer-file-include/hal/board_defs.h'));
    expect(screen.getByTestId('active-editor-file')).toHaveTextContent('include/hal/board_defs.h');

    // Collapsing CHARGE_CRAFT section header hides tree
    fireEvent.click(screen.getByTestId('explorer-section-toggle'));
    expect(screen.queryByTestId('explorer-folder-include')).not.toBeInTheDocument();
  });

  it('creates files under selected/default folder, creates session empty folders, and persists files added inside them', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const { container, unmount } = render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('activity-bar-explorer'));
    await waitFor(() => {
      expect(screen.getByTestId('explorer-folder-src')).toBeInTheDocument();
    });

    // Unselected defaults to src/: typing basename creates src/util.c
    fireEvent.click(screen.getByTestId('explorer-new-file-btn'));
    const fileInput = screen.getByLabelText('New file path');
    // Bad extension rejected with inline error
    fireEvent.change(fileInput, { target: { value: 'notes.txt' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(container.querySelector('.cc-tree-error')).toBeInTheDocument();

    fireEvent.change(fileInput, { target: { value: 'util.c' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => {
      expect(screen.getByTestId('explorer-file-src/util.c')).toBeInTheDocument();
    });

    // Select src folder and create empty subfolder 'drivers'
    fireEvent.click(screen.getByTestId('explorer-folder-src'));
    fireEvent.click(screen.getByTestId('explorer-new-folder-btn'));
    const folderInput = screen.getByLabelText('New folder path');
    fireEvent.change(folderInput, { target: { value: 'drivers' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add Folder' }));
    await waitFor(() => {
      expect(screen.getByTestId('explorer-folder-src/drivers')).toBeInTheDocument();
    });

    // Select src/drivers and create pwm.c inside it -> persists across remount
    fireEvent.click(screen.getByTestId('explorer-folder-src/drivers'));
    fireEvent.click(screen.getByTestId('explorer-new-file-btn'));
    fireEvent.change(screen.getByLabelText('New file path'), {
      target: { value: 'pwm.c' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => {
      expect(screen.getByTestId('explorer-file-src/drivers/pwm.c')).toBeInTheDocument();
    });

    unmount();
    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('explorer-file-src/drivers/pwm.c')).toBeInTheDocument();
      expect(screen.getByTestId('explorer-file-src/util.c')).toBeInTheDocument();
    });
  });

  it('batch-renames and batch-deletes user subfolders with BuildConfig/tab sync, confirm modal, and protected path guards', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      playerFiles: [
        ...initial.playerFiles,
        { path: 'src/drivers/pwm.c', content: 'void pwm_init(void) {}\n', mtimeSeq: 2 },
        { path: 'src/drivers/nested/adc.c', content: 'void adc_init(void) {}\n', mtimeSeq: 3 },
      ],
      buildConfig: {
        compileSources: ['src/main.c', 'src/drivers/pwm.c', 'src/drivers/nested/adc.c'],
        linkObjects: ['build/src/main.o', 'build/src/drivers/pwm.o', 'build/src/drivers/nested/adc.o'],
        includeDirs: ['include'],
        defines: [],
        wall: false,
        optLevel: '-O0',
      },
    });

    const { unmount } = render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('activity-bar-explorer'));
    await waitFor(() => {
      expect(screen.getByTestId('explorer-file-src/drivers/pwm.c')).toBeInTheDocument();
    });

    // Protected targets have no row action buttons (pure VS Code interaction)
    expect(screen.queryByRole('button', { name: 'Rename src' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete src' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Rename include' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete include' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Rename src/main.c' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete src/main.c' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Rename src/drivers' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete src/drivers' })).not.toBeInTheDocument();

    // Open src/drivers/pwm.c in editor tab
    fireEvent.click(screen.getByTestId('explorer-file-src/drivers/pwm.c'));
    expect(screen.getByTestId('active-editor-file')).toHaveTextContent('src/drivers/pwm.c');

    // Rename folder src/drivers -> src/periph via right-click context menu
    fireEvent.contextMenu(screen.getByTestId('explorer-folder-src/drivers'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Rename' }));
    const renameFolderInput = screen.getByLabelText('Rename folder path');
    expect(renameFolderInput).toHaveValue('drivers');
    fireEvent.change(renameFolderInput, { target: { value: 'periph' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));

    await waitFor(() => {
      expect(screen.getByTestId('explorer-folder-src/periph')).toBeInTheDocument();
      expect(screen.getByTestId('explorer-file-src/periph/pwm.c')).toBeInTheDocument();
      expect(screen.getByTestId('explorer-file-src/periph/nested/adc.c')).toBeInTheDocument();
      expect(screen.queryByTestId('explorer-folder-src/drivers')).not.toBeInTheDocument();
    });
    expect(screen.getByTestId('active-editor-file')).toHaveTextContent('src/periph/pwm.c');

    // Verify BuildConfig & persistence after rename
    const afterRename = await bridge.loadWorkspace({ width: 1440, height: 900 });
    expect(afterRename.buildConfig?.compileSources).toEqual([
      'src/main.c',
      'src/periph/pwm.c',
      'src/periph/nested/adc.c',
    ]);
    expect(afterRename.buildConfig?.linkObjects).toEqual([
      'build/src/main.o',
      'build/src/periph/pwm.o',
      'build/src/periph/nested/adc.o',
    ]);

    // Delete folder src/periph via right-click context menu + custom confirmation modal
    fireEvent.contextMenu(screen.getByTestId('explorer-folder-src/periph'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    expect(screen.getByTestId('explorer-delete-modal')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('explorer-delete-confirm-btn'));

    await waitFor(() => {
      expect(screen.queryByTestId('explorer-folder-src/periph')).not.toBeInTheDocument();
      expect(screen.queryByTestId('explorer-file-src/periph/pwm.c')).not.toBeInTheDocument();
    });
    expect(screen.getByTestId('active-editor-file')).toHaveTextContent('src/main.c');

    unmount();
    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });
    expect(screen.getByTestId('explorer-file-src/main.c')).toBeInTheDocument();
    expect(screen.queryByTestId('explorer-folder-src/periph')).not.toBeInTheDocument();
    const afterDelete = await bridge.loadWorkspace({ width: 1440, height: 900 });
    expect(afterDelete.buildConfig?.compileSources).toEqual(['src/main.c']);
  });

  it('shows branched explorer right-click context menu, closes on outside click/Escape, and copies VFS path', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    const bridge = createInMemoryWorkspaceBridge();
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      playerFiles: [
        ...initial.playerFiles,
        { path: 'src/drivers/pwm.c', content: 'void pwm_init(void) {}\n', mtimeSeq: 2 },
      ],
    });

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('activity-bar-explorer'));
    await waitFor(() => {
      expect(screen.getByTestId('explorer-file-src/drivers/pwm.c')).toBeInTheDocument();
    });

    // 1. Protected folder (src): New File, New Folder, Copy Path only
    fireEvent.contextMenu(screen.getByTestId('explorer-folder-src'));
    let menu = screen.getByTestId('explorer-context-menu');
    expect(within(menu).getAllByRole('menuitem').map((m) => m.textContent)).toEqual([
      'New File',
      'New Folder',
      'Copy Path',
    ]);
    // Escape closes context menu
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('explorer-context-menu')).not.toBeInTheDocument();

    // 2. Unprotected folder (src/drivers): New File, New Folder, Rename, Delete, Copy Path
    fireEvent.contextMenu(screen.getByTestId('explorer-folder-src/drivers'));
    menu = screen.getByTestId('explorer-context-menu');
    expect(within(menu).getAllByRole('menuitem').map((m) => m.textContent)).toEqual([
      'New File',
      'New Folder',
      'Rename',
      'Delete',
      'Copy Path',
    ]);
    // Outside click closes context menu
    fireEvent.mouseDown(document.body);
    expect(screen.queryByTestId('explorer-context-menu')).not.toBeInTheDocument();

    // 3. Protected file (src/main.c): Copy Path only
    fireEvent.contextMenu(screen.getByTestId('explorer-file-src/main.c'));
    menu = screen.getByTestId('explorer-context-menu');
    expect(within(menu).getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Copy Path']);
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Copy Path' }));
    expect(writeText).toHaveBeenCalledWith('src/main.c');
    expect(screen.queryByTestId('explorer-context-menu')).not.toBeInTheDocument();

    // 4. Unprotected file (src/drivers/pwm.c): Rename, Delete, Copy Path
    fireEvent.contextMenu(screen.getByTestId('explorer-file-src/drivers/pwm.c'));
    menu = screen.getByTestId('explorer-context-menu');
    expect(within(menu).getAllByRole('menuitem').map((m) => m.textContent)).toEqual([
      'Rename',
      'Delete',
      'Copy Path',
    ]);
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Copy Path' }));
    expect(writeText).toHaveBeenCalledWith('src/drivers/pwm.c');

    // 5. Empty explorer area: New File, New Folder -> creates file under src/
    fireEvent.contextMenu(screen.getByTestId('explorer-body'));
    menu = screen.getByTestId('explorer-context-menu');
    expect(within(menu).getAllByRole('menuitem').map((m) => m.textContent)).toEqual([
      'New File',
      'New Folder',
    ]);
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'New File' }));
    fireEvent.change(screen.getByLabelText('New file path'), { target: { value: 'ctx.c' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => {
      expect(screen.getByTestId('explorer-file-src/ctx.c')).toBeInTheDocument();
    });
  });

  it('supports keyboard navigation (ArrowUp/Down/Left/Right), Enter, F2, Delete, and Escape in explorer tree', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      playerFiles: [
        ...initial.playerFiles,
        { path: 'src/drivers/pwm.c', content: 'void pwm_init(void) {}\n', mtimeSeq: 2 },
      ],
    });

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('activity-bar-explorer'));
    await waitFor(() => {
      expect(screen.getByTestId('explorer-file-src/drivers/pwm.c')).toBeInTheDocument();
    });

    const tree = screen.getByRole('tree', { name: 'CHARGE_CRAFT files' });
    tree.focus();

    // ArrowDown moves selection from first row (include) -> src -> src/drivers
    fireEvent.keyDown(tree, { key: 'ArrowDown' });
    expect(screen.getByTestId('explorer-folder-include').closest('[role="treeitem"]')).toHaveAttribute(
      'aria-selected',
      'true',
    );
    fireEvent.keyDown(tree, { key: 'ArrowDown' });
    expect(screen.getByTestId('explorer-folder-src').closest('[role="treeitem"]')).toHaveAttribute(
      'aria-selected',
      'true',
    );
    fireEvent.keyDown(tree, { key: 'ArrowDown' });
    expect(
      screen.getByTestId('explorer-folder-src/drivers').closest('[role="treeitem"]'),
    ).toHaveAttribute('aria-selected', 'true');

    // F2 on protected folder (src) does nothing; on non-protected src/drivers opens rename
    fireEvent.keyDown(tree, { key: 'ArrowUp' }); // back to src
    fireEvent.keyDown(tree, { key: 'F2' });
    expect(screen.queryByLabelText('Rename folder path')).not.toBeInTheDocument();
    fireEvent.keyDown(tree, { key: 'Delete' });
    expect(screen.queryByTestId('explorer-delete-modal')).not.toBeInTheDocument();

    fireEvent.keyDown(tree, { key: 'ArrowDown' }); // src/drivers (expanded)
    // ArrowLeft collapses expanded folder src/drivers
    fireEvent.keyDown(tree, { key: 'ArrowLeft' });
    expect(screen.queryByTestId('explorer-file-src/drivers/pwm.c')).not.toBeInTheDocument();

    // ArrowRight expands collapsed folder src/drivers
    fireEvent.keyDown(tree, { key: 'ArrowRight' });
    expect(screen.getByTestId('explorer-file-src/drivers/pwm.c')).toBeInTheDocument();

    // ArrowRight on already expanded folder moves to first child (src/drivers/pwm.c)
    fireEvent.keyDown(tree, { key: 'ArrowRight' });
    expect(
      screen.getByTestId('explorer-file-src/drivers/pwm.c').closest('[role="treeitem"]'),
    ).toHaveAttribute('aria-selected', 'true');

    // Enter on file opens it in editor
    fireEvent.keyDown(tree, { key: 'Enter' });
    expect(screen.getByTestId('active-editor-file')).toHaveTextContent('src/drivers/pwm.c');

    // F2 on non-protected file starts inline rename; Escape cancels it
    fireEvent.keyDown(tree, { key: 'F2' });
    expect(screen.getByLabelText('Rename file path')).toHaveValue('pwm.c');
    fireEvent.keyDown(screen.getByLabelText('Rename file path'), { key: 'Escape' });
    expect(screen.queryByLabelText('Rename file path')).not.toBeInTheDocument();

    // ArrowLeft on file moves back to parent folder (src/drivers)
    fireEvent.keyDown(tree, { key: 'ArrowLeft' });
    expect(
      screen.getByTestId('explorer-folder-src/drivers').closest('[role="treeitem"]'),
    ).toHaveAttribute('aria-selected', 'true');

    // Delete on non-protected folder opens custom delete modal; Escape closes it
    fireEvent.keyDown(tree, { key: 'Delete' });
    expect(screen.getByTestId('explorer-delete-modal')).toBeInTheDocument();
    fireEvent.keyDown(screen.getByTestId('explorer-delete-modal'), { key: 'Escape' });
    expect(screen.queryByTestId('explorer-delete-modal')).not.toBeInTheDocument();

    // Enter on folder toggles collapse/expand
    fireEvent.keyDown(tree, { key: 'Enter' });
    expect(screen.queryByTestId('explorer-file-src/drivers/pwm.c')).not.toBeInTheDocument();
  });

  it('shows dirty indicator (●) on unsaved Explorer file rows and removes it when save completes', async () => {
    const baseBridge = createInMemoryWorkspaceBridge();
    let resolvePendingSave: (() => void) | null = null;
    const bridge: WorkspaceBridgeApi = {
      ...baseBridge,
      saveWorkspace: vi.fn<WorkspaceBridgeApi['saveWorkspace']>(async (payload) => {
        const saved = await baseBridge.saveWorkspace(payload);
        await new Promise<void>((resolve) => {
          resolvePendingSave = () => resolve();
        });
        return saved;
      }),
    };

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('codemirror-editor')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('activity-bar-explorer'));

    expect(screen.queryByTestId('explorer-dirty-src/main.c')).not.toBeInTheDocument();

    const cmRoot = screen.getByTestId('codemirror-editor').querySelector('.cm-editor') as HTMLElement | null;
    expect(cmRoot).not.toBeNull();
    const cmView = EditorView.findFromDOM(cmRoot!);
    expect(cmView).not.toBeNull();
    cmView!.dispatch({
      changes: { from: 0, insert: '// unsaved edit\n' },
    });

    await waitFor(() => {
      expect(screen.getByTestId('explorer-dirty-src/main.c')).toHaveTextContent('●');
    });

    // Wait for debounced saveWorkspace call, then resolve it
    await waitFor(() => {
      expect(bridge.saveWorkspace).toHaveBeenCalled();
      expect(resolvePendingSave).not.toBeNull();
    });
    resolvePendingSave!();

    await waitFor(() => {
      expect(screen.queryByTestId('explorer-dirty-src/main.c')).not.toBeInTheDocument();
    });
  });

  it('displays file diagnostic severity badges and bubbles error-priority dots to all ancestor folders', async () => {
    const baseBridge = createInMemoryWorkspaceBridge();
    const initial = await baseBridge.loadWorkspace({ width: 1440, height: 900 });
    await baseBridge.saveWorkspace({
      ...initial,
      playerFiles: [
        ...initial.playerFiles,
        { path: 'src/hal/pwm.c', content: 'int pwm(void) { return 0; }\n', mtimeSeq: 2 },
        { path: 'src/hal/gpio/pin.c', content: 'int pin(void) { return 0; }\n', mtimeSeq: 3 },
        { path: 'include/hal/board.h', content: '#pragma once\n', mtimeSeq: 4 },
      ],
    });

    const bridge: WorkspaceBridgeApi = {
      ...baseBridge,
      buildProject: vi.fn<WorkspaceBridgeApi['buildProject']>(async () => ({
        ok: false,
        failedStage: 'compile',
        rawLog: 'compile failed',
        diagnostics: [
          {
            stage: 'compile',
            stageLabel: '컴파일',
            severity: 'error',
            message: 'expected ;',
            explanation: 'missing semicolon',
            file: 'src/hal/pwm.c',
            line: 1,
            column: 10,
            manualSectionId: 'c-syntax',
          },
          {
            stage: 'compile',
            stageLabel: '컴파일',
            severity: 'warning',
            message: 'unused variable',
            explanation: 'unused var',
            file: 'src/hal/pwm.c',
            line: 1,
            column: 5,
            manualSectionId: 'c-syntax',
          },
          {
            stage: 'compile',
            stageLabel: '컴파일',
            severity: 'warning',
            message: 'implicit conversion',
            explanation: 'conversion warning',
            file: 'src/hal/gpio/pin.c',
            line: 1,
            column: 1,
            manualSectionId: 'c-syntax',
          },
          {
            stage: 'compile',
            stageLabel: '컴파일',
            severity: 'warning',
            message: 'header warning',
            explanation: 'header warn',
            file: 'include/hal/board.h',
            line: 1,
            column: 1,
            manualSectionId: 'c-syntax',
          },
        ],
      })),
    };

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('activity-bar-explorer'));
    await waitFor(() => {
      expect(screen.getByTestId('explorer-file-src/hal/pwm.c')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('sandbox-run-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('explorer-diag-badge-src/hal/pwm.c')).toHaveTextContent('1');
    });

    // File rows: severity emphasis + representative count badge
    expect(screen.getByTestId('explorer-diag-badge-src/hal/pwm.c')).toHaveClass('is-error');
    expect(screen.getByTestId('explorer-file-src/hal/pwm.c').closest('[role="treeitem"]')).toHaveClass('is-diag-error');

    expect(screen.getByTestId('explorer-diag-badge-src/hal/gpio/pin.c')).toHaveTextContent('1');
    expect(screen.getByTestId('explorer-diag-badge-src/hal/gpio/pin.c')).toHaveClass('is-warning');
    expect(screen.getByTestId('explorer-file-src/hal/gpio/pin.c').closest('[role="treeitem"]')).toHaveClass('is-diag-warning');

    expect(screen.getByTestId('explorer-diag-badge-include/hal/board.h')).toHaveTextContent('1');
    expect(screen.getByTestId('explorer-diag-badge-include/hal/board.h')).toHaveClass('is-warning');

    // Ancestor folders: status dots bubbled up with error taking priority over warning
    expect(screen.getByTestId('explorer-folder-diag-src/hal/gpio')).toHaveClass('is-warning');
    expect(screen.getByTestId('explorer-folder-diag-src/hal')).toHaveClass('is-error');
    expect(screen.getByTestId('explorer-folder-diag-src')).toHaveClass('is-error');
    expect(screen.getByTestId('explorer-folder-diag-include/hal')).toHaveClass('is-warning');
    expect(screen.getByTestId('explorer-folder-diag-include')).toHaveClass('is-warning');
  });

  it('moves files and user subfolders via drag-and-drop with drop highlight, BuildConfig/tab/empty-folder sync, and protected/root/self/collision blocks', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      playerFiles: [
        ...initial.playerFiles,
        { path: 'src/hal/led.c', content: 'void led_on(void) {}\n', mtimeSeq: 2 },
        { path: 'src/drivers/nested/adc.c', content: 'void adc_init(void) {}\n', mtimeSeq: 3 },
        { path: 'src/drivers/dup.c', content: 'void dup_a(void) {}\n', mtimeSeq: 4 },
        { path: 'src/other/dup.c', content: 'void dup_b(void) {}\n', mtimeSeq: 5 },
      ],
      buildConfig: {
        compileSources: ['src/main.c', 'src/hal/led.c', 'src/drivers/nested/adc.c'],
        linkObjects: ['build/src/main.o', 'build/src/hal/led.o', 'build/src/drivers/nested/adc.o'],
        includeDirs: ['include'],
        defines: [],
        wall: false,
        optLevel: '-O0',
      },
    });

    const { container, unmount } = render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('activity-bar-explorer'));
    await waitFor(() => {
      expect(screen.getByTestId('explorer-file-src/hal/led.c')).toBeInTheDocument();
    });

    // Create an empty session subfolder under src/drivers to verify empty folder sync on move
    fireEvent.click(screen.getByTestId('explorer-folder-src/drivers'));
    fireEvent.click(screen.getByTestId('explorer-new-folder-btn'));
    fireEvent.change(screen.getByLabelText('New folder path'), { target: { value: 'empty_sub' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add Folder' }));
    await waitFor(() => {
      expect(screen.getByTestId('explorer-folder-src/drivers/empty_sub')).toBeInTheDocument();
    });

    // Protected targets are non-draggable and attempting dragStart shows inline error
    const mainFileRow = screen.getByTestId('explorer-file-src/main.c').closest('[role="treeitem"]')!;
    const srcFolderRow = screen.getByTestId('explorer-folder-src').closest('[role="treeitem"]')!;
    const includeFolderRow = screen.getByTestId('explorer-folder-include').closest('[role="treeitem"]')!;
    expect(mainFileRow).toHaveAttribute('draggable', 'false');
    expect(srcFolderRow).toHaveAttribute('draggable', 'false');
    expect(includeFolderRow).toHaveAttribute('draggable', 'false');

    fireEvent.dragStart(mainFileRow);
    expect(container.querySelector('.cc-tree-error')).toBeInTheDocument();

    // Open src/hal/led.c so we verify open editor tab sync
    fireEvent.click(screen.getByTestId('explorer-file-src/hal/led.c'));
    expect(screen.getByTestId('active-editor-file')).toHaveTextContent('src/hal/led.c');

    // Drag src/hal/led.c over src/drivers -> highlights target folder, drop moves file
    const ledFileRow = screen.getByTestId('explorer-file-src/hal/led.c').closest('[role="treeitem"]')!;
    const driversFolderRow = screen.getByTestId('explorer-folder-src/drivers').closest('[role="treeitem"]')!;
    expect(ledFileRow).toHaveAttribute('draggable', 'true');

    fireEvent.dragStart(ledFileRow);
    fireEvent.dragOver(driversFolderRow);
    expect(driversFolderRow).toHaveClass('is-drop-target');
    fireEvent.drop(driversFolderRow);
    fireEvent.dragEnd(ledFileRow);

    await waitFor(() => {
      expect(screen.getByTestId('explorer-file-src/drivers/led.c')).toBeInTheDocument();
      expect(screen.queryByTestId('explorer-file-src/hal/led.c')).not.toBeInTheDocument();
    });
    expect(driversFolderRow).not.toHaveClass('is-drop-target');
    expect(screen.getByTestId('active-editor-file')).toHaveTextContent('src/drivers/led.c');

    // Name collision blocked with inline error: src/other/dup.c -> src/drivers (already has dup.c)
    const otherDupRow = screen.getByTestId('explorer-file-src/other/dup.c').closest('[role="treeitem"]')!;
    fireEvent.dragStart(otherDupRow);
    fireEvent.dragOver(driversFolderRow);
    fireEvent.drop(driversFolderRow);
    fireEvent.dragEnd(otherDupRow);
    expect(container.querySelector('.cc-tree-error')).toBeInTheDocument();
    expect(screen.getByTestId('explorer-file-src/other/dup.c')).toBeInTheDocument();

    // Root-level drop blocked with inline error
    fireEvent.dragStart(otherDupRow);
    fireEvent.dragOver(screen.getByTestId('explorer-body'));
    fireEvent.drop(screen.getByTestId('explorer-body'));
    fireEvent.dragEnd(otherDupRow);
    expect(container.querySelector('.cc-tree-error')).toBeInTheDocument();

    // Drag subfolder src/drivers onto its own descendant src/drivers/nested -> no highlight, drop blocked with error
    const currentDriversRow = screen.getByTestId('explorer-folder-src/drivers').closest('[role="treeitem"]')!;
    const nestedRow = screen.getByTestId('explorer-folder-src/drivers/nested').closest('[role="treeitem"]')!;
    fireEvent.dragStart(currentDriversRow);
    fireEvent.dragOver(nestedRow);
    expect(nestedRow).not.toHaveClass('is-drop-target');
    fireEvent.drop(nestedRow);
    fireEvent.dragEnd(currentDriversRow);
    expect(container.querySelector('.cc-tree-error')).toBeInTheDocument();

    // Drag subfolder src/drivers onto include -> moves files, empty subfolder, BuildConfig, and open tab
    fireEvent.dragStart(currentDriversRow);
    fireEvent.dragOver(includeFolderRow);
    expect(includeFolderRow).toHaveClass('is-drop-target');
    fireEvent.drop(includeFolderRow);
    fireEvent.dragEnd(currentDriversRow);

    await waitFor(() => {
      expect(screen.getByTestId('explorer-folder-include/drivers')).toBeInTheDocument();
      expect(screen.getByTestId('explorer-file-include/drivers/led.c')).toBeInTheDocument();
      expect(screen.getByTestId('explorer-file-include/drivers/nested/adc.c')).toBeInTheDocument();
      expect(screen.getByTestId('explorer-folder-include/drivers/empty_sub')).toBeInTheDocument();
      expect(screen.queryByTestId('explorer-folder-src/drivers')).not.toBeInTheDocument();
    });
    expect(screen.getByTestId('active-editor-file')).toHaveTextContent('include/drivers/led.c');

    const saved = await bridge.loadWorkspace({ width: 1440, height: 900 });
    expect(saved.buildConfig?.compileSources).toEqual([
      'src/main.c',
      'include/drivers/led.c',
      'include/drivers/nested/adc.c',
    ]);
    expect(saved.buildConfig?.linkObjects).toEqual([
      'build/src/main.o',
      'build/include/drivers/led.o',
      'build/include/drivers/nested/adc.o',
    ]);

    // Remount and verify persisted file moves
    unmount();
    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('explorer-file-include/drivers/led.c')).toBeInTheDocument();
      expect(screen.getByTestId('explorer-file-include/drivers/nested/adc.c')).toBeInTheDocument();
    });
  });

  it('integrates Help > 업데이트 확인… menu, StatusBar auto indicator, UpdateBanner, and removes Top HUD update button & StatusBar version', async () => {
    const baseBridge = createInMemoryWorkspaceBridge();
    let emitUpdateStatus: ((status: AppUpdateStatus) => void) | null = null;
    const checkForUpdates = vi.fn(async () => ({
      state: 'checking' as const,
      source: 'manual' as const,
    }));
    const quitAndInstallUpdate = vi.fn(async () => true);

    const bridge: WorkspaceBridgeApi = {
      ...baseBridge,
      getAppVersion: async () => '2.0.0',
      getUpdateStatus: async () => ({ state: 'idle' }),
      checkForUpdates,
      quitAndInstallUpdate,
      onUpdateStatus: (listener) => {
        emitUpdateStatus = listener;
        return () => {
          emitUpdateStatus = null;
        };
      },
    };

    const { unmount } = render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
      expect(screen.getByTestId('titlebar-title')).toHaveTextContent('Charge Craft v2.0.0');
    });

    // Top HUD update button & StatusBar version label are removed
    expect(screen.queryByTestId('hud-check-updates-btn')).not.toBeInTheDocument();
    expect(screen.queryByTestId('hud-update-badge')).not.toBeInTheDocument();
    expect(screen.queryByTestId('hud-update-spinner')).not.toBeInTheDocument();
    expect(screen.queryByTestId('status-bar-version')).not.toBeInTheDocument();

    // Initial idle state: Help > 업데이트 확인… is enabled
    fireEvent.click(screen.getByTestId('titlebar-menu-help'));
    expect(screen.getByTestId('titlebar-menuitem-check-update')).toHaveTextContent('업데이트 확인…');
    expect(screen.getByTestId('titlebar-menuitem-check-update')).not.toBeDisabled();

    // Auto checking: UpdateBanner hidden, StatusBar indicator visible, Help menu item disabled
    act(() => {
      emitUpdateStatus?.({ state: 'checking', source: 'auto' });
    });
    expect(screen.queryByTestId('update-banner')).not.toBeInTheDocument();
    expect(screen.getByTestId('status-bar-update-indicator')).toHaveTextContent('업데이트 확인 중…');
    expect(screen.getByTestId('titlebar-menuitem-check-update')).toHaveTextContent('업데이트 확인 중…');
    expect(screen.getByTestId('titlebar-menuitem-check-update')).toBeDisabled();

    // Auto available: Help menu item & StatusBar indicator reflect preparing state
    act(() => {
      emitUpdateStatus?.({ state: 'available', version: '2.1.0', source: 'auto' });
    });
    expect(screen.queryByTestId('update-banner')).not.toBeInTheDocument();
    expect(screen.getByTestId('status-bar-update-indicator')).toHaveTextContent('업데이트 다운로드 준비 중…');
    expect(screen.getByTestId('titlebar-menuitem-check-update')).toHaveTextContent('업데이트 다운로드 준비 중…');
    expect(screen.getByTestId('titlebar-menuitem-check-update')).toBeDisabled();

    // Auto downloading: Help menu item & StatusBar indicator reflect progress percentage
    act(() => {
      emitUpdateStatus?.({ state: 'downloading', version: '2.1.0', percent: 50, source: 'auto' });
    });
    expect(screen.queryByTestId('update-banner')).not.toBeInTheDocument();
    expect(screen.getByTestId('status-bar-update-indicator')).toHaveTextContent('업데이트 다운로드 중… (50%)');
    expect(screen.getByTestId('titlebar-menuitem-check-update')).toHaveTextContent('업데이트 다운로드 중… (50%)');
    expect(screen.getByTestId('titlebar-menuitem-check-update')).toBeDisabled();

    // Disabled menu item click must not trigger checkForUpdates
    fireEvent.click(screen.getByTestId('titlebar-menuitem-check-update'));
    expect(checkForUpdates).not.toHaveBeenCalled();

    // Return to up-to-date (manual) -> StatusBar indicator hides, UpdateBanner opens, menu item re-enabled
    act(() => {
      emitUpdateStatus?.({ state: 'up-to-date', currentVersion: '2.0.0', source: 'manual' });
    });
    expect(screen.queryByTestId('status-bar-update-indicator')).not.toBeInTheDocument();
    expect(screen.getByTestId('update-banner')).toHaveTextContent('v2.0.0');
    expect(screen.getByTestId('titlebar-menuitem-check-update')).toHaveTextContent('업데이트 확인…');
    expect(screen.getByTestId('titlebar-menuitem-check-update')).not.toBeDisabled();

    fireEvent.click(screen.getByTestId('update-banner-dismiss'));
    expect(screen.queryByTestId('update-banner')).not.toBeInTheDocument();

    // Clicking Help > 업데이트 확인… triggers manual check and shows manual downloading progress in UpdateBanner
    fireEvent.click(screen.getByTestId('titlebar-menuitem-check-update'));
    expect(checkForUpdates).toHaveBeenCalledTimes(1);

    act(() => {
      emitUpdateStatus?.({ state: 'downloading', version: '2.1.0', percent: 75, source: 'manual' });
    });
    expect(screen.getByTestId('update-banner')).toHaveTextContent('75%');
    expect(screen.queryByTestId('status-bar-update-indicator')).not.toBeInTheDocument();

    // Downloaded shows UpdateBanner; dismissing and clicking Help > 업데이트 설치 준비됨 (배너 열기) reopens banner without re-checking
    act(() => {
      emitUpdateStatus?.({ state: 'downloaded', version: '2.1.0', source: 'auto' });
    });
    expect(screen.getByTestId('update-banner')).toHaveTextContent('2.1.0');

    fireEvent.click(screen.getByTestId('update-banner-dismiss'));
    expect(screen.queryByTestId('update-banner')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('titlebar-menu-help'));
    const reopenItem = screen.getByTestId('titlebar-menuitem-check-update');
    expect(reopenItem).toHaveTextContent('업데이트 설치 준비됨 (배너 열기)');
    expect(reopenItem).not.toBeDisabled();

    fireEvent.click(reopenItem);
    expect(checkForUpdates).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('update-banner')).toHaveTextContent('2.1.0');

    fireEvent.click(screen.getByTestId('update-banner-install'));
    expect(quitAndInstallUpdate).toHaveBeenCalledTimes(1);

    unmount();

    // AuxiliaryWindowView never renders UpdateBanner
    render(
      <AuxiliaryWindowView
        bridge={bridge}
        windowId="aux-1"
        target={{ kind: 'file', path: 'src/main.c' }}
      />,
    );
    expect(screen.getByTestId('auxiliary-window-view')).toBeInTheDocument();
    expect(screen.queryByTestId('update-banner')).not.toBeInTheDocument();
  });

  it('requires user confirmation before quitAndInstall when dirtyPaths is non-empty', async () => {
    const baseBridge = createInMemoryWorkspaceBridge();
    let emitUpdateStatus: ((status: AppUpdateStatus) => void) | null = null;
    const quitAndInstallUpdate = vi.fn(async () => true);

    const bridge: WorkspaceBridgeApi = {
      ...baseBridge,
      getAppVersion: async () => '2.0.0',
      getUpdateStatus: async () => ({ state: 'downloaded', version: '2.1.0', source: 'auto' }),
      quitAndInstallUpdate,
      onUpdateStatus: (listener) => {
        emitUpdateStatus = listener;
        return () => {
          emitUpdateStatus = null;
        };
      },
    };

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('codemirror-editor')).toBeInTheDocument();
      expect(screen.getByTestId('update-banner')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('activity-bar-explorer'));

    // Make src/main.c dirty via CodeMirror edit
    const cmContent = screen.getByTestId('codemirror-editor').querySelector('.cm-content');
    const view = EditorView.findFromDOM(cmContent as HTMLElement)!;
    act(() => {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: '// unsaved change\n' },
      });
    });

    expect(screen.getByTestId('explorer-dirty-src/main.c')).toBeInTheDocument();

    // Clicking install opens dirty confirmation modal instead of calling quitAndInstallUpdate immediately
    fireEvent.click(screen.getByTestId('update-banner-install'));
    expect(quitAndInstallUpdate).not.toHaveBeenCalled();
    expect(screen.getByTestId('update-dirty-confirm-modal')).toBeInTheDocument();

    // Cancelling keeps app open without installing and allows clicking install again
    fireEvent.click(screen.getByTestId('update-dirty-cancel-btn'));
    expect(screen.queryByTestId('update-dirty-confirm-modal')).not.toBeInTheDocument();
    expect(quitAndInstallUpdate).not.toHaveBeenCalled();
    expect(screen.getByTestId('update-banner-install')).toBeEnabled();
    expect(screen.getByTestId('update-banner-install')).toHaveTextContent('지금 재시작하여 설치');

    // Confirming proceeds with quitAndInstallUpdate
    fireEvent.click(screen.getByTestId('update-banner-install'));
    fireEvent.click(screen.getByTestId('update-dirty-confirm-btn'));
    expect(quitAndInstallUpdate).toHaveBeenCalledTimes(1);
    expect(emitUpdateStatus).not.toBeNull();
  });

  it('shows installing state while quitAndInstallUpdate is pending and recovers when rejected', async () => {
    const baseBridge = createInMemoryWorkspaceBridge();
    let resolveInstall: ((accepted: boolean) => void) | null = null;
    const quitAndInstallUpdate = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          resolveInstall = resolve;
        }),
    );

    const bridge: WorkspaceBridgeApi = {
      ...baseBridge,
      getAppVersion: async () => '2.0.0',
      getUpdateStatus: async () => ({ state: 'downloaded', version: '2.1.0', source: 'manual' }),
      quitAndInstallUpdate,
    };

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('update-banner-install')).toBeInTheDocument();
    });

    const installBtn = screen.getByTestId('update-banner-install');
    const laterBtn = screen.getByTestId('update-banner-later');

    fireEvent.click(installBtn);
    expect(quitAndInstallUpdate).toHaveBeenCalledTimes(1);
    expect(installBtn).toHaveTextContent('설치 준비 중…');
    expect(installBtn).toBeDisabled();
    expect(laterBtn).toBeDisabled();

    // Duplicate click while installing is ignored
    fireEvent.click(installBtn);
    expect(quitAndInstallUpdate).toHaveBeenCalledTimes(1);

    // Rejecting installation restores clickable state
    await act(async () => {
      resolveInstall?.(false);
    });
    expect(installBtn).toHaveTextContent('지금 재시작하여 설치');
    expect(installBtn).toBeEnabled();
    expect(laterBtn).toBeEnabled();

    fireEvent.click(installBtn);
    expect(quitAndInstallUpdate).toHaveBeenCalledTimes(2);
  });

  it('transitions 0-1 tutorial src/main.c to 1-1 (injecting include/bit_utils.h + demo main.c) and then 1-1 demo to 1-2 4-function starter without overwriting existing 1-2+ code', async () => {
    const baseBridge = createInMemoryWorkspaceBridge();
    const initial = await baseBridge.loadWorkspace({ width: 1440, height: 900 });
    expect(initial.layout.activeStageId).toBe('0-1');
    expect(initial.playerFiles.find((f) => f.path === 'src/main.c')?.content).toContain(
      'tutorial_turn_on_status_led',
    );

    // Mark 0-1 and 1-1 as cleared so 1-1 and 1-2 are unlocked in Tech Tree
    await baseBridge.saveWorkspace({
      playerFiles: initial.playerFiles,
      layout: initial.layout,
      stageProgress: {
        '0-1': { status: 'cleared', clearedAt: '2026-12-06T00:00:00Z' },
        '1-1': { status: 'cleared', clearedAt: '2026-12-06T00:01:00Z' },
      },
      milestoneSnapshots: initial.milestoneSnapshots,
      buildConfig: initial.buildConfig,
    });

    render(<WorkbenchShell bridge={baseBridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('codemirror-editor')).toBeInTheDocument();
    });

    // Open Tech Tree and navigate to 1-1
    fireEvent.click(screen.getByRole('button', { name: 'Tech Tree & Cert' }));
    await waitFor(() => {
      expect(screen.getByTestId('tech-node-1-1')).toBeInTheDocument();
    });
    fireEvent.doubleClick(screen.getByTestId('tech-node-1-1'));

    await waitFor(() => {
      const cmContent = screen.getByTestId('codemirror-editor').querySelector('.cm-content');
      expect(cmContent?.textContent).toContain('reg_set_bit');
      expect(cmContent?.textContent).not.toContain('tutorial_turn_on_status_led');
    });

    // include/bit_utils.h must be injected in Explorer
    fireEvent.click(screen.getByRole('button', { name: 'Explorer' }));
    await waitFor(() => {
      expect(screen.getByTestId('explorer-file-include/bit_utils.h')).toBeInTheDocument();
    });

    // Now navigate to 1-2: 1-1 demo main.c transitions to 1-2 4-function starter
    fireEvent.click(screen.getByRole('button', { name: 'Tech Tree & Cert' }));
    await waitFor(() => {
      expect(screen.getByTestId('tech-node-1-2')).toBeInTheDocument();
    });
    fireEvent.doubleClick(screen.getByTestId('tech-node-1-2'));

    await waitFor(() => {
      const cmContent = screen.getByTestId('codemirror-editor').querySelector('.cm-content');
      const editorText = cmContent?.textContent ?? '';
      expect(editorText).toContain('gpio_init_outputs');
      expect(editorText).toContain('gpio_set_status_led');
      expect(editorText).not.toContain('reg_set_bit');
      // Must NOT auto-insert an active #include "bit_utils.h" directive, but should guide via comment
      expect(editorText).not.toMatch(/^\s*#include\s+"bit_utils\.h"/m);
      expect(editorText).toContain('bit_utils.h');
    });

    // Edit 1-2 code and switch back to 0-1 then 1-2: must NOT overwrite player's 1-2 code
    const cmContent = screen.getByTestId('codemirror-editor').querySelector('.cm-content');
    const view = EditorView.findFromDOM(cmContent as HTMLElement)!;
    act(() => {
      view.dispatch({
        changes: { from: 0, insert: '// player-1-2-custom-marker\n' },
      });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Tech Tree & Cert' }));
    await waitFor(() => {
      expect(screen.getByTestId('tech-node-0-1')).toBeInTheDocument();
    });
    fireEvent.doubleClick(screen.getByTestId('tech-node-0-1'));

    fireEvent.click(screen.getByRole('button', { name: 'Tech Tree & Cert' }));
    await waitFor(() => {
      expect(screen.getByTestId('tech-node-1-2')).toBeInTheDocument();
    });
    fireEvent.doubleClick(screen.getByTestId('tech-node-1-2'));

    await waitFor(() => {
      const updatedText = screen.getByTestId('codemirror-editor').querySelector('.cm-content')?.textContent ?? '';
      expect(updatedText).toContain('player-1-2-custom-marker');
      expect(updatedText).toContain('gpio_init_outputs');
    });
  });

  it('separates Testbed controls into Sandbox and Verify groups with role tooltips', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('testbed-stage')).toBeInTheDocument();
    });

    const sandboxGroup = screen.getByTestId('testbed-sandbox-group');
    const verifyGroup = screen.getByTestId('testbed-verify-group');

    expect(sandboxGroup).toHaveTextContent(/실험실 실행 \(Sandbox\)/);
    expect(verifyGroup).toHaveTextContent(/미션 채점 · 제출 \(Verify\)/);

    const runBtn = screen.getByTestId('sandbox-run-btn');
    const pauseBtn = screen.getByTestId('sandbox-pause-btn');
    const resetBtn = screen.getByTestId('sandbox-reset-btn');
    const speedSelect = screen.getByTestId('sandbox-speed-select');
    const verifyBtn = screen.getByTestId('verify-btn');

    expect(sandboxGroup).toContainElement(runBtn);
    expect(sandboxGroup).toContainElement(pauseBtn);
    expect(sandboxGroup).toContainElement(resetBtn);
    expect(sandboxGroup).toContainElement(speedSelect);
    expect(sandboxGroup).not.toContainElement(verifyBtn);

    expect(verifyGroup).toContainElement(verifyBtn);
    expect(verifyGroup).not.toContainElement(runBtn);

    expect(runBtn.getAttribute('title')).toMatch(/main\(\)/);
    expect(pauseBtn.getAttribute('title')).toMatch(/일시\s*정지/);
    expect(resetBtn.getAttribute('title')).toMatch(/초기/);
    expect(verifyBtn.getAttribute('title')).toMatch(/채점/);
  });

  it('toggles collapsible Testbed usage mini guide from header "? 사용법" button', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('testbed-stage')).toBeInTheDocument();
    });

    const toggleBtn = screen.getByTestId('testbed-usage-guide-toggle');
    expect(toggleBtn).toHaveTextContent('? 사용법');
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('testbed-usage-guide')).not.toBeInTheDocument();

    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    const guide = screen.getByTestId('testbed-usage-guide');
    expect(guide).toBeInTheDocument();
    expect(guide).toHaveTextContent(/Sandbox Run/);
    expect(guide).toHaveTextContent(/main\(\)/);
    expect(guide).toHaveTextContent(/Verify/);
    expect(guide).toHaveTextContent(/자동 채점/);

    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('testbed-usage-guide')).not.toBeInTheDocument();
  });

  it('renders custom TitleBar with File/Help menus wired to quitApp, Docs & Help, and showAppVersion', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const quitSpy = vi.spyOn(bridge, 'quitApp');
    const showVersionSpy = vi.spyOn(bridge, 'showAppVersion');

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('titlebar-title')).toHaveTextContent('Charge Craft v2.0.0');
    });

    // Help > Docs & Help switches left sidebar to docs view
    fireEvent.click(screen.getByTestId('titlebar-menu-help'));
    fireEvent.click(screen.getByTestId('titlebar-menuitem-docs'));
    await waitFor(() => {
      expect(screen.getByTestId('activity-bar-docs')).toHaveClass('is-active');
    });

    // Help > 버전 정보 calls bridge.showAppVersion()
    fireEvent.click(screen.getByTestId('titlebar-menu-help'));
    fireEvent.click(screen.getByTestId('titlebar-menuitem-version'));
    expect(showVersionSpy).toHaveBeenCalledTimes(1);

    // File > 종료 calls bridge.quitApp()
    fireEvent.click(screen.getByTestId('titlebar-menu-file'));
    fireEvent.click(screen.getByTestId('titlebar-menuitem-quit'));
    expect(quitSpy).toHaveBeenCalledTimes(1);
  });

  it('resets editor tabs to stage initial file on stage switch, preserves on same-stage re-entry, and keeps auxiliary windows open', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      stageProgress: {
        '0-1': { status: 'cleared', clearedAt: '2026-11-23T00:00:00Z' },
        '1-1': { status: 'cleared', clearedAt: '2026-11-23T00:01:00Z' },
      },
    });
    const closeAllAuxSpy = vi.spyOn(bridge, 'closeAllAuxiliaryWindows');

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });

    // Open a manual doc tab and split it into secondary pane while on 0-1
    fireEvent.click(screen.getByRole('button', { name: 'Docs & Help' }));
    await waitFor(() => {
      expect(screen.getByTestId('docs-sidebar-pane')).toBeInTheDocument();
    });
    const docsPane = screen.getByTestId('docs-sidebar-pane');
    fireEvent.click(within(docsPane).getByRole('button', { name: /3\. GPIO/ }));
    await waitFor(() => {
      expect(screen.getByTestId('editor-tab-primary-1')).toBeInTheDocument();
    });
    fireEvent.contextMenu(screen.getByTestId('editor-tab-primary-1'));
    fireEvent.click(screen.getByTestId('tab-context-split-right'));
    await waitFor(() => {
      expect(screen.getByTestId('editor-pane-secondary')).toBeInTheDocument();
      expect(screen.getByTestId('editor-tab-secondary-0')).toBeInTheDocument();
    });

    // Re-enter the same stage (0-1) via Tech Tree: tabs and split pane must be preserved
    fireEvent.click(screen.getByRole('button', { name: 'Tech Tree & Cert' }));
    await waitFor(() => {
      expect(screen.getByTestId('tech-node-0-1')).toBeInTheDocument();
    });
    fireEvent.doubleClick(screen.getByTestId('tech-node-0-1'));
    await waitFor(() => {
      expect(screen.getByTestId('editor-pane-secondary')).toBeInTheDocument();
      expect(screen.getByTestId('editor-tab-primary-0')).toHaveTextContent('main.c');
      expect(screen.getByTestId('editor-tab-secondary-0')).toBeInTheDocument();
    });

    // Switch to 1-1: collapses secondary pane, closes old tabs, opens only include/bit_utils.h
    fireEvent.click(screen.getByRole('button', { name: 'Tech Tree & Cert' }));
    await waitFor(() => {
      expect(screen.getByTestId('tech-node-1-1')).toBeInTheDocument();
    });
    fireEvent.doubleClick(screen.getByTestId('tech-node-1-1'));

    await waitFor(() => {
      expect(screen.queryByTestId('editor-pane-secondary')).not.toBeInTheDocument();
      expect(screen.getByTestId('editor-tab-primary-0')).toHaveTextContent('bit_utils.h');
      expect(screen.queryByTestId('editor-tab-primary-1')).not.toBeInTheDocument();
      expect(screen.getByTestId('active-editor-file')).toHaveTextContent('bit_utils.h');
    });
    expect(closeAllAuxSpy).not.toHaveBeenCalled();

    // Switch to 1-2: resets tabs to src/main.c
    fireEvent.click(screen.getByRole('button', { name: 'Tech Tree & Cert' }));
    await waitFor(() => {
      expect(screen.getByTestId('tech-node-1-2')).toBeInTheDocument();
    });
    fireEvent.doubleClick(screen.getByTestId('tech-node-1-2'));

    await waitFor(() => {
      expect(screen.getByTestId('editor-tab-primary-0')).toHaveTextContent('main.c');
      expect(screen.queryByTestId('editor-tab-primary-1')).not.toBeInTheDocument();
      expect(screen.getByTestId('active-editor-file')).toHaveTextContent('main.c');
    });
    expect(closeAllAuxSpy).not.toHaveBeenCalled();
  });

  it('flushes pending debounced save on dirty update restart confirm and syncs aux code-change & toggle-breakpoint through session', async () => {
    const baseBridge = createInMemoryWorkspaceBridge();
    const saveWorkspaceSpy = vi.fn(baseBridge.saveWorkspace);
    const quitAndInstallUpdate = vi.fn(async () => true);
    let auxCommandListener: ((cmd: Parameters<Parameters<WorkspaceBridgeApi['onAuxiliaryCommand']>[0]>[0]) => void) | null = null;

    const bridge: WorkspaceBridgeApi = {
      ...baseBridge,
      saveWorkspace: saveWorkspaceSpy,
      getUpdateStatus: async () => ({ state: 'downloaded', version: '2.1.0', source: 'auto' }),
      quitAndInstallUpdate,
      onAuxiliaryCommand: (listener) => {
        auxCommandListener = listener;
        return () => {
          auxCommandListener = null;
        };
      },
    };

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('codemirror-editor')).toBeInTheDocument();
      expect(screen.getByTestId('update-banner')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('activity-bar-explorer'));
    saveWorkspaceSpy.mockClear();

    // Aux code-change marks src/main.c dirty in session and schedules debounced save
    act(() => {
      auxCommandListener?.({
        type: 'code-change',
        filePath: 'src/main.c',
        content: '// edited from aux window\nint main(void) { return 0; }\n',
      });
      auxCommandListener?.({
        type: 'toggle-breakpoint',
        filePath: 'src/main.c',
        line: 2,
      });
    });

    expect(screen.getByTestId('explorer-dirty-src/main.c')).toBeInTheDocument();
    expect(saveWorkspaceSpy).not.toHaveBeenCalled();

    // Triggering install opens dirty modal; confirming flushes pending save immediately before quitAndInstallUpdate
    fireEvent.click(screen.getByTestId('update-banner-install'));
    expect(screen.getByTestId('update-dirty-confirm-modal')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('update-dirty-confirm-btn'));

    expect(saveWorkspaceSpy).toHaveBeenCalledTimes(1);
    expect(saveWorkspaceSpy.mock.calls[0]?.[0].playerFiles.find((f) => f.path === 'src/main.c')?.content).toContain(
      '// edited from aux window',
    );
    expect(quitAndInstallUpdate).toHaveBeenCalledTimes(1);
  });
});
