// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import { splitEditorPane, type DockedWorkbenchLayout } from '../../src/core/persistence/DockedWorkbenchLayout';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import { createInitialSimulationSnapshot } from '../../src/core/simulation/SimulationSession';
import { PaneWorkspace } from '../../src/renderer/workbench/PaneWorkspace';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';

const INITIAL_SIM_SNAPSHOT = createInitialSimulationSnapshot();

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

if (typeof window.DragEvent === 'undefined') {
  class PolyfillDragEvent extends MouseEvent {
    readonly dataTransfer: DataTransfer | null;
    constructor(type: string, params: DragEventInit = {}) {
      super(type, params);
      this.dataTransfer = params.dataTransfer ?? null;
    }
  }
  window.DragEvent = PolyfillDragEvent as unknown as typeof DragEvent;
}

function createSplitPrimaryLayout(baseLayout: DockedWorkbenchLayout): DockedWorkbenchLayout {
  const split = splitEditorPane(baseLayout, { width: 1440, height: 900 });
  return {
    ...split,
    editor: {
      ...split.editor,
      activePane: 'primary',
    },
  };
}

async function createBridgeWithHalLed(splitPrimary = false) {
  const bridge = createInMemoryWorkspaceBridge();
  const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
  await bridge.saveWorkspace({
    ...initial,
    layout: splitPrimary ? createSplitPrimaryLayout(initial.layout) : initial.layout,
    playerFiles: [
      ...initial.playerFiles,
      { path: 'include/hal_led.h', content: '#pragma once\nvoid led_on(void);\n', mtimeSeq: 2 },
    ],
  });
  return bridge;
}

describe('PaneWorkspace (Multi-Tab, 2-Pane Split, Tab DnD & Debugger)', () => {
  it('renders only tabs and close buttons in the tab bar without right-side action buttons or memory badge', () => {
    render(
      <PaneWorkspace
        editorLayout={{
          primaryPane: { tabs: [{ kind: 'file', path: 'src/main.c' }], activeTabIndex: 0 },
          secondaryPane: null,
          activePane: 'primary',
          splitRatio: 0.5,
        }}
        playerFiles={[{ path: 'src/main.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 1 }]}
        dirtyPaths={new Set()}
        simStatus="idle"
        displayedSnapshot={INITIAL_SIM_SNAPSHOT}
        isSnapshotCursorActive={false}
        breakpoints={[]}
        jumpToLocation={null}
        onUpdateLayout={vi.fn()}
        onCodeChange={vi.fn()}
        onToggleBreakpoint={vi.fn()}
        onDebugContinue={vi.fn()}
        onDebugStepOver={vi.fn()}
        onDebugStepInto={vi.fn()}
        onDebugStepInstruction={vi.fn()}
        onOpenManualSection={vi.fn()}
        onPopOutTab={vi.fn()}
      />,
    );

    const tabBar = screen.getByTestId('editor-tab-bar-primary');
    expect(within(tabBar).getByTestId('editor-tab-primary-0')).toHaveTextContent('src/main.c');
    expect(within(tabBar).getByTestId('close-tab-primary-0')).toBeInTheDocument();

    expect(tabBar.querySelector('.cc-tab-actions')).toBeNull();
    expect(screen.queryByTestId('popout-active-tab-btn')).not.toBeInTheDocument();
    expect(screen.queryByTestId('split-editor-btn')).not.toBeInTheDocument();
    expect(screen.queryByTestId('preprocessed-preview-btn')).not.toBeInTheDocument();
    expect(screen.queryByTestId('build-button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('build-memory-usage')).not.toBeInTheDocument();
  });

  it('opens tabs from Explorer, switches tabs, tracks dirty state, closes tabs, and persists across remount', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      playerFiles: [
        ...initial.playerFiles,
        { path: 'include/hal_led.h', content: '#pragma once\nvoid led_on(void);\n', mtimeSeq: 2 },
      ],
    });

    const { unmount } = render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('editor-pane-primary')).toBeInTheDocument();
    });

    // Initially only src/main.c is open
    const primaryPane = screen.getByTestId('editor-pane-primary');
    expect(within(primaryPane).getByTestId('editor-tab-primary-0')).toHaveTextContent('src/main.c');
    expect(screen.getByTestId('active-editor-file')).toHaveTextContent('src/main.c');

    // Open Explorer and click include/hal_led.h -> opens second tab and focuses it
    fireEvent.click(screen.getByTestId('activity-bar-explorer'));
    fireEvent.click(await screen.findByTestId('explorer-file-include/hal_led.h'));
    await waitFor(() => {
      expect(within(primaryPane).getByTestId('editor-tab-primary-1')).toHaveTextContent('include/hal_led.h');
      expect(screen.getByTestId('active-editor-file')).toHaveTextContent('include/hal_led.h');
    });

    // Click src/main.c tab -> switches back to src/main.c
    fireEvent.click(within(primaryPane).getByTestId('editor-tab-primary-0'));
    await waitFor(() => {
      expect(screen.getByTestId('active-editor-file')).toHaveTextContent('src/main.c');
    });

    // Close include/hal_led.h tab via × button
    fireEvent.click(within(primaryPane).getByTestId('close-tab-primary-1'));
    await waitFor(() => {
      expect(within(primaryPane).queryByTestId('editor-tab-primary-1')).not.toBeInTheDocument();
    });

    // Re-open include/hal_led.h and remount to verify persistence
    fireEvent.click(screen.getByTestId('explorer-file-include/hal_led.h'));
    await waitFor(() => {
      expect(within(primaryPane).getByTestId('editor-tab-primary-1')).toHaveTextContent('include/hal_led.h');
    });

    unmount();
    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      const remountedPrimary = screen.getByTestId('editor-pane-primary');
      expect(within(remountedPrimary).getByTestId('editor-tab-primary-0')).toHaveTextContent('src/main.c');
      expect(within(remountedPrimary).getByTestId('editor-tab-primary-1')).toHaveTextContent('include/hal_led.h');
    });
  });

  it('splits into 2 panes, resizes via draggable sash (25%-75%), and auto-collapses when last secondary tab closes', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: createSplitPrimaryLayout(initial.layout),
      playerFiles: [
        ...initial.playerFiles,
        { path: 'include/hal_led.h', content: '#pragma once\nvoid led_on(void);\n', mtimeSeq: 2 },
      ],
    });

    const { unmount } = render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('editor-pane-primary')).toBeInTheDocument();
      expect(screen.getByTestId('editor-pane-secondary')).toBeInTheDocument();
      expect(screen.getByTestId('editor-split-sash')).toBeInTheDocument();
    });

    const workspaceEl = screen.getByTestId('pane-workspace');
    workspaceEl.getBoundingClientRect = () =>
      ({ left: 0, right: 1000, width: 1000, top: 0, bottom: 600, height: 600, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;

    const sash = screen.getByTestId('editor-split-sash');
    fireEvent.pointerDown(sash, { pointerId: 1, clientX: 500 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 300 });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 300 });

    expect(screen.getByTestId('editor-pane-primary')).toHaveStyle({ flexBasis: '30%' });

    // Clamp to 25% min and 75% max
    fireEvent.pointerDown(sash, { pointerId: 2, clientX: 300 });
    fireEvent.pointerMove(window, { pointerId: 2, clientX: 100 });
    fireEvent.pointerUp(window, { pointerId: 2, clientX: 100 });
    expect(screen.getByTestId('editor-pane-primary')).toHaveStyle({ flexBasis: '25%' });

    fireEvent.pointerDown(sash, { pointerId: 3, clientX: 250 });
    fireEvent.pointerMove(window, { pointerId: 3, clientX: 900 });
    fireEvent.pointerUp(window, { pointerId: 3, clientX: 900 });
    expect(screen.getByTestId('editor-pane-primary')).toHaveStyle({ flexBasis: '75%' });

    // Remount and verify 2-pane split & ratio persisted
    unmount();
    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('editor-pane-secondary')).toBeInTheDocument();
      expect(screen.getByTestId('editor-pane-primary')).toHaveStyle({ flexBasis: '75%' });
    });

    // Double-click sash resets to 50%
    fireEvent.doubleClick(screen.getByTestId('editor-split-sash'));
    expect(screen.getByTestId('editor-pane-primary')).toHaveStyle({ flexBasis: '50%' });

    // Close last tab in secondary pane -> auto-collapses to single pane
    fireEvent.click(screen.getByTestId('close-tab-secondary-0'));
    await waitFor(() => {
      expect(screen.queryByTestId('editor-pane-secondary')).not.toBeInTheDocument();
      expect(screen.queryByTestId('editor-split-sash')).not.toBeInTheDocument();
    });
  });

  it('reorders tabs within a pane and moves tabs across panes via drag-and-drop, persisting across remount', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: createSplitPrimaryLayout(initial.layout),
      playerFiles: [
        ...initial.playerFiles,
        { path: 'include/hal_led.h', content: '#pragma once\nvoid led_on(void);\n', mtimeSeq: 2 },
        { path: 'src/hal_led.c', content: '#include "hal_led.h"\nvoid led_on(void) {}\n', mtimeSeq: 3 },
      ],
    });

    const { unmount } = render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('editor-pane-primary')).toBeInTheDocument();
      expect(screen.getByTestId('editor-pane-secondary')).toBeInTheDocument();
    });

    // Open Explorer and open include/hal_led.h and src/hal_led.c in primary pane
    fireEvent.click(screen.getByTestId('activity-bar-explorer'));
    fireEvent.click(await screen.findByTestId('explorer-file-include/hal_led.h'));
    fireEvent.click(screen.getByTestId('explorer-file-src/hal_led.c'));
    await waitFor(() => {
      expect(screen.getByTestId('editor-tab-primary-2')).toHaveTextContent('src/hal_led.c');
    });

    // Drag tab 2 (src/hal_led.c) onto tab 0 (src/main.c) -> reorder within primary pane
    fireEvent.dragStart(screen.getByTestId('editor-tab-primary-2'));
    fireEvent.dragOver(screen.getByTestId('editor-tab-primary-0'));
    fireEvent.drop(screen.getByTestId('editor-tab-primary-0'));
    fireEvent.dragEnd(screen.getByTestId('editor-tab-primary-2'));

    await waitFor(() => {
      expect(screen.getByTestId('editor-tab-primary-0')).toHaveTextContent('src/hal_led.c');
      expect(screen.getByTestId('editor-tab-primary-1')).toHaveTextContent('src/main.c');
      expect(screen.getByTestId('editor-tab-primary-2')).toHaveTextContent('include/hal_led.h');
    });

    // Drag include/hal_led.h (primary-2) onto secondary tab bar -> moves across panes
    const movingTab = screen.getByTestId('editor-tab-primary-2');
    fireEvent.dragStart(movingTab);
    fireEvent.dragOver(screen.getByTestId('editor-tab-bar-secondary'));
    fireEvent.drop(screen.getByTestId('editor-tab-bar-secondary'));
    fireEvent.dragEnd(movingTab);

    await waitFor(() => {
      expect(screen.queryByTestId('editor-tab-primary-2')).not.toBeInTheDocument();
      expect(screen.getByTestId('editor-tab-secondary-1')).toHaveTextContent('include/hal_led.h');
    });

    // Verify persistence across remount
    unmount();
    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('editor-tab-primary-0')).toHaveTextContent('src/hal_led.c');
      expect(screen.getByTestId('editor-tab-primary-1')).toHaveTextContent('src/main.c');
      expect(screen.getByTestId('editor-tab-secondary-0')).toHaveTextContent('src/main.c');
      expect(screen.getByTestId('editor-tab-secondary-1')).toHaveTextContent('include/hal_led.h');
    });
  });

  it('shows debug toolbar when PAUSED, toggles per-file breakpoints, and enforces read-only Snapshot Cursor highlight', async () => {
    const onToggleBreakpoint = vi.fn();
    const onDebugContinue = vi.fn();
    const onDebugStepOver = vi.fn();
    const onDebugStepInto = vi.fn();
    const onDebugStepInstruction = vi.fn();

    render(
      <PaneWorkspace
        editorLayout={{
          primaryPane: { tabs: [{ kind: 'file', path: 'src/main.c' }], activeTabIndex: 0 },
          secondaryPane: { tabs: [{ kind: 'file', path: 'include/hal_led.h' }], activeTabIndex: 0 },
          activePane: 'primary',
          splitRatio: 0.5,
        }}
        playerFiles={[
          { path: 'src/main.c', content: 'int main(void) {\n  int x = 1;\n  return x;\n}\n', mtimeSeq: 1 },
          { path: 'include/hal_led.h', content: '#pragma once\nvoid led_on(void);\n', mtimeSeq: 1 },
        ]}
        dirtyPaths={new Set(['src/main.c'])}
        simStatus="paused"
        displayedSnapshot={{
          ...INITIAL_SIM_SNAPSHOT,
          status: 'paused',
          cycleCount: 42,
          location: { file: 'src/main.c', line: 2, column: 3 },
        }}
        isSnapshotCursorActive
        breakpoints={[{ file: 'src/main.c', line: 2 }]}
        jumpToLocation={null}
        onUpdateLayout={vi.fn()}
        onCodeChange={vi.fn()}
        onToggleBreakpoint={onToggleBreakpoint}
        onDebugContinue={onDebugContinue}
        onDebugStepOver={onDebugStepOver}
        onDebugStepInto={onDebugStepInto}
        onDebugStepInstruction={onDebugStepInstruction}
        onOpenManualSection={vi.fn()}
      />,
    );

    // Dirty indicator on primary-0
    expect(screen.getByTestId('editor-tab-primary-0')).toHaveAttribute('data-dirty', 'true');
    expect(screen.getByTestId('dirty-tab-primary-0')).toBeInTheDocument();

    // Debug toolbar controls
    expect(screen.getByTestId('debug-toolbar')).toBeInTheDocument();
    expect(screen.getByTestId('snapshot-cursor-readonly')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('debug-continue-btn'));
    fireEvent.click(screen.getByTestId('debug-step-over-btn'));
    fireEvent.click(screen.getByTestId('debug-step-into-btn'));
    fireEvent.click(screen.getByTestId('debug-step-inst-btn'));
    expect(onDebugContinue).toHaveBeenCalledTimes(1);
    expect(onDebugStepOver).toHaveBeenCalledTimes(1);
    expect(onDebugStepInto).toHaveBeenCalledTimes(1);
    expect(onDebugStepInstruction).toHaveBeenCalledTimes(1);

    // Active pane editor shows execution line 2, breakpoint 2, and read-only Snapshot Cursor state
    const primaryEditor = within(screen.getByTestId('editor-pane-primary')).getByTestId('codemirror-editor');
    expect(primaryEditor).toHaveAttribute('data-execution-line', '2');
    expect(primaryEditor).toHaveAttribute('data-breakpoints', '2');
    expect(primaryEditor).toHaveAttribute('data-readonly', 'true');

    // Secondary pane (include/hal_led.h) does not show src/main.c's execution line or breakpoint
    const secondaryEditor = within(screen.getByTestId('editor-pane-secondary')).getByTestId('codemirror-editor');
    expect(secondaryEditor).not.toHaveAttribute('data-execution-line', '2');
    expect(secondaryEditor).toHaveAttribute('data-breakpoints', '');

    // Toggle gutter breakpoint in primary pane
    await waitFor(() => {
      expect(
        primaryEditor.querySelectorAll('.cm-breakpoint-gutter .cm-gutterElement').length,
      ).toBeGreaterThanOrEqual(2);
    });
    const gutterElements = primaryEditor.querySelectorAll('.cm-breakpoint-gutter .cm-gutterElement');
    fireEvent.mouseDown(gutterElements[1]!);
    expect(onToggleBreakpoint).toHaveBeenCalledWith('src/main.c', 1);
  });

  it('shows left/right split preview on single-pane edge drag and splits on drop for single and multi-tab', async () => {
    const bridge = await createBridgeWithHalLed();

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('editor-body-primary')).toBeInTheDocument();
    });

    const bodyEl = screen.getByTestId('editor-body-primary');
    bodyEl.getBoundingClientRect = () =>
      ({ left: 0, right: 1000, width: 1000, top: 0, bottom: 600, height: 600, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;

    // Single-tab drag: left edge -> center -> right edge -> drop
    const soleTab = screen.getByTestId('editor-tab-primary-0');
    fireEvent.dragStart(soleTab);
    fireEvent.dragOver(bodyEl, { clientX: 100 });
    expect(screen.getByTestId('editor-split-preview-left')).toBeInTheDocument();

    fireEvent.dragOver(bodyEl, { clientX: 500 });
    expect(screen.queryByTestId('editor-split-preview-left')).not.toBeInTheDocument();
    expect(screen.queryByTestId('editor-split-preview-right')).not.toBeInTheDocument();

    fireEvent.dragOver(bodyEl, { clientX: 850 });
    expect(screen.getByTestId('editor-split-preview-right')).toBeInTheDocument();

    fireEvent.drop(bodyEl, { clientX: 850 });
    fireEvent.dragEnd(soleTab);

    await waitFor(() => {
      expect(screen.queryByTestId('editor-split-preview-right')).not.toBeInTheDocument();
      expect(screen.getByTestId('editor-pane-secondary')).toBeInTheDocument();
      expect(screen.getByTestId('editor-tab-primary-0')).toHaveTextContent('src/main.c');
      expect(screen.getByTestId('editor-tab-secondary-0')).toHaveTextContent('src/main.c');
      expect(screen.getByTestId('editor-pane-secondary')).toHaveClass('is-active-pane');
    });

    // Collapse back to single pane, open a second tab, and test multi-tab left edge drop
    fireEvent.click(screen.getByTestId('close-tab-secondary-0'));
    await waitFor(() => {
      expect(screen.queryByTestId('editor-pane-secondary')).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('activity-bar-explorer'));
    fireEvent.click(await screen.findByTestId('explorer-file-include/hal_led.h'));
    await waitFor(() => {
      expect(screen.getByTestId('editor-tab-primary-1')).toHaveTextContent('include/hal_led.h');
    });

    const primaryBody = screen.getByTestId('editor-body-primary');
    primaryBody.getBoundingClientRect = () =>
      ({ left: 0, right: 1000, width: 1000, top: 0, bottom: 600, height: 600, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;

    const secondTab = screen.getByTestId('editor-tab-primary-1');
    fireEvent.dragStart(secondTab);
    fireEvent.dragOver(primaryBody, { clientX: 150 });
    expect(screen.getByTestId('editor-split-preview-left')).toBeInTheDocument();
    fireEvent.drop(primaryBody, { clientX: 150 });
    fireEvent.dragEnd(secondTab);

    await waitFor(() => {
      expect(screen.getByTestId('editor-tab-primary-0')).toHaveTextContent('include/hal_led.h');
      expect(screen.queryByTestId('editor-tab-primary-1')).not.toBeInTheDocument();
      expect(screen.getByTestId('editor-tab-secondary-0')).toHaveTextContent('src/main.c');
      expect(screen.getByTestId('editor-pane-primary')).toHaveClass('is-active-pane');
    });
  });

  it('moves tabs across panes when dropped onto the other pane body in 2-pane mode and maintains invariants', async () => {
    const bridge = await createBridgeWithHalLed(true);

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('editor-pane-primary')).toBeInTheDocument();
      expect(screen.getByTestId('editor-pane-secondary')).toBeInTheDocument();
    });

    // Open include/hal_led.h in primary pane so primary has [src/main.c, include/hal_led.h] and secondary has [src/main.c]
    fireEvent.click(screen.getByTestId('activity-bar-explorer'));
    fireEvent.click(await screen.findByTestId('explorer-file-include/hal_led.h'));
    await waitFor(() => {
      expect(screen.getByTestId('editor-tab-primary-1')).toHaveTextContent('include/hal_led.h');
    });

    // Same-pane body drop is ignored
    const primaryTab1 = screen.getByTestId('editor-tab-primary-1');
    fireEvent.dragStart(primaryTab1);
    fireEvent.dragOver(screen.getByTestId('editor-body-primary'));
    fireEvent.drop(screen.getByTestId('editor-body-primary'));
    fireEvent.dragEnd(primaryTab1);
    expect(screen.getByTestId('editor-tab-primary-1')).toHaveTextContent('include/hal_led.h');

    // Cross-pane body drop: drag include/hal_led.h onto secondary body -> moves to secondary
    fireEvent.dragStart(screen.getByTestId('editor-tab-primary-1'));
    fireEvent.dragOver(screen.getByTestId('editor-body-secondary'));
    expect(screen.getByTestId('editor-body-secondary')).toHaveClass('is-body-drop-target');
    fireEvent.drop(screen.getByTestId('editor-body-secondary'));
    fireEvent.dragEnd(primaryTab1);

    await waitFor(() => {
      expect(screen.queryByTestId('editor-tab-primary-1')).not.toBeInTheDocument();
      expect(screen.getByTestId('editor-tab-secondary-1')).toHaveTextContent('include/hal_led.h');
      expect(screen.getByTestId('editor-body-secondary')).not.toHaveClass('is-body-drop-target');
    });

    // Dragging sole tab from primary onto secondary body -> primary becomes empty, so secondary promotes to primary and collapses to 1 pane!
    const solePrimaryTab = screen.getByTestId('editor-tab-primary-0');
    fireEvent.dragStart(solePrimaryTab);
    fireEvent.dragOver(screen.getByTestId('editor-body-secondary'));
    fireEvent.drop(screen.getByTestId('editor-body-secondary'));
    fireEvent.dragEnd(solePrimaryTab);

    await waitFor(() => {
      expect(screen.queryByTestId('editor-pane-secondary')).not.toBeInTheDocument();
      expect(screen.getByTestId('editor-tab-primary-0')).toHaveTextContent('src/main.c');
      expect(screen.getByTestId('editor-tab-primary-1')).toHaveTextContent('include/hal_led.h');
    });
  });

  it('shows pop-out and split-right items in tab context menu and splits target tab right on click', async () => {
    const bridge = await createBridgeWithHalLed();

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('editor-tab-primary-0')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('activity-bar-explorer'));
    fireEvent.click(await screen.findByTestId('explorer-file-include/hal_led.h'));
    await waitFor(() => {
      expect(screen.getByTestId('editor-tab-primary-1')).toHaveTextContent('include/hal_led.h');
    });

    // Right-click on tab 0 (src/main.c, even while tab 1 is active) -> context menu shows both items
    fireEvent.contextMenu(screen.getByTestId('editor-tab-primary-0'), { clientX: 120, clientY: 40 });
    const menu = screen.getByTestId('tab-context-menu');
    expect(within(menu).getByTestId('tab-context-popout')).toHaveTextContent('↗ 새 창으로 분리');
    const splitRightBtn = within(menu).getByTestId('tab-context-split-right');
    expect(splitRightBtn).toHaveTextContent('◫ 오른쪽으로 분할');

    fireEvent.click(splitRightBtn);
    await waitFor(() => {
      expect(screen.queryByTestId('tab-context-menu')).not.toBeInTheDocument();
      expect(screen.getByTestId('editor-pane-secondary')).toBeInTheDocument();
      expect(screen.getByTestId('editor-tab-secondary-0')).toHaveTextContent('src/main.c');
      expect(screen.getByTestId('editor-pane-secondary')).toHaveClass('is-active-pane');
    });
  });

  it('shows pop-out feedback badge when dragging tab to window boundary or outside viewport and hides it on return or drag end', () => {
    const onPopOutTab = vi.fn();
    render(
      <PaneWorkspace
        editorLayout={{
          primaryPane: { tabs: [{ kind: 'file', path: 'src/main.c' }], activeTabIndex: 0 },
          secondaryPane: null,
          activePane: 'primary',
          splitRatio: 0.5,
        }}
        playerFiles={[{ path: 'src/main.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 1 }]}
        dirtyPaths={new Set()}
        simStatus="idle"
        displayedSnapshot={INITIAL_SIM_SNAPSHOT}
        isSnapshotCursorActive={false}
        breakpoints={[]}
        jumpToLocation={null}
        onUpdateLayout={vi.fn()}
        onCodeChange={vi.fn()}
        onToggleBreakpoint={vi.fn()}
        onDebugContinue={vi.fn()}
        onDebugStepOver={vi.fn()}
        onDebugStepInto={vi.fn()}
        onDebugStepInstruction={vi.fn()}
        onOpenManualSection={vi.fn()}
        onPopOutTab={onPopOutTab}
      />,
    );

    const tab = screen.getByTestId('editor-tab-primary-0');
    const bodyEl = screen.getByTestId('editor-body-primary');
    bodyEl.getBoundingClientRect = () =>
      ({ left: 100, right: 900, width: 800, top: 80, bottom: 680, height: 600, x: 100, y: 80, toJSON: () => ({}) }) as DOMRect;

    fireEvent.dragStart(tab);
    expect(screen.queryByTestId('tab-popout-drop-badge')).not.toBeInTheDocument();

    // Drag to window right edge threshold (maximized window simulation)
    fireEvent.dragOver(window, { clientX: window.innerWidth - 4, clientY: 300 });
    expect(screen.getByTestId('tab-popout-drop-badge')).toHaveTextContent('↗ 놓으면 새 창으로 분리');

    // Return inside editor body -> badge disappears
    fireEvent.dragOver(bodyEl, { clientX: 500, clientY: 300 });
    expect(screen.queryByTestId('tab-popout-drop-badge')).not.toBeInTheDocument();

    // Drag outside viewport -> badge reappears
    fireEvent.dragOver(window, { clientX: -20, clientY: 200 });
    expect(screen.getByTestId('tab-popout-drop-badge')).toBeInTheDocument();

    // Drag ends inside editor (cancelled without popout) -> badge disappears
    fireEvent.dragEnd(tab, { clientX: 500, clientY: 300 });
    expect(screen.queryByTestId('tab-popout-drop-badge')).not.toBeInTheDocument();
    expect(onPopOutTab).not.toHaveBeenCalled();

    // Drag to left/bottom window boundary and drop -> triggers onPopOutTab once and clears badge
    fireEvent.dragStart(tab);
    fireEvent.dragOver(window, { clientX: 4, clientY: 300 });
    expect(screen.getByTestId('tab-popout-drop-badge')).toBeInTheDocument();
    fireEvent.drop(window, { clientX: 4, clientY: 300 });
    fireEvent.dragEnd(tab, { clientX: 4, clientY: 300 });
    expect(screen.queryByTestId('tab-popout-drop-badge')).not.toBeInTheDocument();
    expect(onPopOutTab).toHaveBeenCalledTimes(1);
    expect(onPopOutTab).toHaveBeenCalledWith('primary', 0);
  });

  it('renders pure vector SVG file/doc icons and monochrome close SVG without polluting tab label textContent', () => {
    const registry = new CurriculumRegistry();
    const docSection = registry.getManualSection('mcu-gpio', '0-1');
    expect(docSection).toBeDefined();
    const onUpdateLayout = vi.fn();

    render(
      <PaneWorkspace
        editorLayout={{
          primaryPane: {
            tabs: [
              { kind: 'file', path: 'src/main.c' },
              { kind: 'file', path: 'include/hal_led.h' },
              { kind: 'file', path: 'Makefile' },
              { kind: 'file', path: 'notes.txt' },
              { kind: 'doc', tab: 'datasheet', sectionId: 'mcu-gpio' },
            ],
            activeTabIndex: 0,
          },
          secondaryPane: null,
          activePane: 'primary',
          splitRatio: 0.5,
        }}
        playerFiles={[
          { path: 'src/main.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 1 },
          { path: 'include/hal_led.h', content: '#pragma once\n', mtimeSeq: 2 },
          { path: 'Makefile', content: 'all:\n', mtimeSeq: 3 },
          { path: 'notes.txt', content: 'readme\n', mtimeSeq: 4 },
        ]}
        dirtyPaths={new Set()}
        registry={registry}
        activeStageId="0-1"
        simStatus="idle"
        displayedSnapshot={INITIAL_SIM_SNAPSHOT}
        isSnapshotCursorActive={false}
        breakpoints={[]}
        jumpToLocation={null}
        onUpdateLayout={onUpdateLayout}
        onCodeChange={vi.fn()}
        onToggleBreakpoint={vi.fn()}
        onDebugContinue={vi.fn()}
        onDebugStepOver={vi.fn()}
        onDebugStepInto={vi.fn()}
        onDebugStepInstruction={vi.fn()}
        onOpenManualSection={vi.fn()}
        onPopOutTab={vi.fn()}
      />,
    );

    const expected: Array<{ index: number; variant: string; label: string }> = [
      { index: 0, variant: 'c-source', label: 'src/main.c' },
      { index: 1, variant: 'header', label: 'include/hal_led.h' },
      { index: 2, variant: 'makefile', label: 'Makefile' },
      { index: 3, variant: 'generic', label: 'notes.txt' },
      { index: 4, variant: 'doc', label: docSection!.title },
    ];

    for (const item of expected) {
      const tabBtn = screen.getByTestId(`editor-tab-primary-${item.index}`);
      expect(tabBtn.textContent).toBe(item.label);
      expect(tabBtn).toHaveAttribute('title', item.label);

      const icon = tabBtn.querySelector(`svg[data-tab-icon-variant="${item.variant}"]`);
      expect(icon).not.toBeNull();
      expect(icon).toHaveAttribute('aria-hidden', 'true');
      expect(icon!.querySelectorAll('path').length).toBeGreaterThan(0);
      expect(icon!.querySelectorAll('text').length).toBe(0);

      const closeBtn = screen.getByTestId(`close-tab-primary-${item.index}`);
      expect(closeBtn).toHaveAttribute('aria-label', `Close ${item.label}`);
      expect(closeBtn.textContent).toBe('');
      const closeIcon = closeBtn.querySelector('svg[data-icon="close"]');
      expect(closeIcon).not.toBeNull();
      expect(closeIcon).toHaveAttribute('aria-hidden', 'true');
      expect(closeIcon!.querySelectorAll('path').length).toBeGreaterThan(0);
    }

    expect(screen.getByTestId('active-editor-file').textContent).toBe('src/main.c');

    fireEvent.click(screen.getByTestId('close-tab-primary-1'));
    expect(onUpdateLayout).toHaveBeenCalledTimes(1);
  });

  it('switches is-active-pane class between primary and secondary panes when clicking tabs in 2-pane split mode', async () => {
    const bridge = await createBridgeWithHalLed(true);
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('editor-pane-primary')).toBeInTheDocument();
      expect(screen.getByTestId('editor-pane-secondary')).toBeInTheDocument();
    });

    expect(screen.getByTestId('editor-pane-primary')).toHaveClass('is-active-pane');
    expect(screen.getByTestId('editor-pane-secondary')).not.toHaveClass('is-active-pane');

    fireEvent.click(screen.getByTestId('editor-tab-secondary-0'));
    await waitFor(() => {
      expect(screen.getByTestId('editor-pane-primary')).not.toHaveClass('is-active-pane');
      expect(screen.getByTestId('editor-pane-secondary')).toHaveClass('is-active-pane');
    });

    fireEvent.click(screen.getByTestId('editor-tab-primary-0'));
    await waitFor(() => {
      expect(screen.getByTestId('editor-pane-primary')).toHaveClass('is-active-pane');
      expect(screen.getByTestId('editor-pane-secondary')).not.toHaveClass('is-active-pane');
    });
  });

  it('renders public system header tabs with a read-only badge, readOnly editor state, and blocks edits or dirty state', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      stageProgress: {
        ...initial.stageProgress,
        '1-1': { status: 'cleared' },
        '1-4': { status: 'not_started' },
      },
      layout: {
        ...initial.layout,
        activeStageId: '1-4',
        editor: {
          ...initial.layout.editor,
          primaryPane: {
            tabs: [
              { kind: 'file', path: 'src/main.c' },
              { kind: 'file', path: 'system/include/mcu.h' },
            ],
            activeTabIndex: 1,
          },
        },
      },
    });

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('editor-tab-primary-1')).toBeInTheDocument();
    });

    const sysTab = screen.getByTestId('editor-tab-primary-1');
    expect(sysTab).toHaveTextContent('system/include/mcu.h');
    expect(within(sysTab).getByTestId('readonly-tab-primary-1')).toHaveTextContent('Read-Only');

    const editorHost = screen.getByTestId('codemirror-editor');
    expect(editorHost).toHaveAttribute('data-readonly', 'true');
    expect(editorHost.textContent).toContain('GPIO');
    expect(screen.queryByTestId('dirty-tab-primary-1')).not.toBeInTheDocument();
  });

  it('does not expose internal system files such as verify_* or crt0.s in editor tabs', () => {
    render(
      <PaneWorkspace
        editorLayout={{
          primaryPane: { tabs: [{ kind: 'file', path: 'system/verify_harness_1_1.c' }], activeTabIndex: 0 },
          secondaryPane: null,
          activePane: 'primary',
          splitRatio: 0.5,
        }}
        playerFiles={[{ path: 'src/main.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 1 }]}
        dirtyPaths={new Set()}
        activeStageId="1-4"
        simStatus="idle"
        displayedSnapshot={INITIAL_SIM_SNAPSHOT}
        isSnapshotCursorActive={false}
        breakpoints={[]}
        jumpToLocation={null}
        onUpdateLayout={vi.fn()}
        onCodeChange={vi.fn()}
        onToggleBreakpoint={vi.fn()}
        onDebugContinue={vi.fn()}
        onDebugStepOver={vi.fn()}
        onDebugStepInto={vi.fn()}
        onDebugStepInstruction={vi.fn()}
        onOpenManualSection={vi.fn()}
        onPopOutTab={vi.fn()}
      />,
    );

    expect(screen.queryByTestId('codemirror-editor')).not.toBeInTheDocument();
    expect(screen.getByTestId('editor-empty-primary')).toBeInTheDocument();
  });

  it('wires Go to Definition, Find References Peek, and Reference selection through a cohesive intelligence adapter', () => {
    const goToDefinition = vi.fn();
    const findReferences = vi.fn();
    const selectReference = vi.fn();
    const closeReferencesPeek = vi.fn();
    const onCursorChange = vi.fn();

    render(
      <PaneWorkspace
        editorLayout={{
          primaryPane: { tabs: [{ kind: 'file', path: 'src/main.c' }], activeTabIndex: 0 },
          secondaryPane: null,
          activePane: 'primary',
          splitRatio: 0.5,
        }}
        playerFiles={[{ path: 'src/main.c', content: 'void foo(void);\nint main(void) { foo(); return 0; }\n', mtimeSeq: 1 }]}
        dirtyPaths={new Set()}
        simStatus="idle"
        displayedSnapshot={INITIAL_SIM_SNAPSHOT}
        isSnapshotCursorActive={false}
        breakpoints={[]}
        jumpToLocation={{ line: 2, column: 18, seq: 1 }}
        onUpdateLayout={vi.fn()}
        onCodeChange={vi.fn()}
        onToggleBreakpoint={vi.fn()}
        onDebugContinue={vi.fn()}
        onDebugStepOver={vi.fn()}
        onDebugStepInto={vi.fn()}
        onDebugStepInstruction={vi.fn()}
        onOpenManualSection={vi.fn()}
        intelligence={{
          referencesPeek: (() => {
            const refs = [
              { file: 'src/main.c', line: 1, column: 6, from: 5, to: 8, role: 'declaration' as const, lineText: 'void foo(void);', matchStart: 5, matchEnd: 8 },
              { file: 'src/main.c', line: 2, column: 18, from: 33, to: 36, role: 'reference' as const, lineText: 'int main(void) { foo(); return 0; }', matchStart: 17, matchEnd: 20 },
            ];
            return {
              symbolName: 'foo',
              totalCount: 2,
              groups: [{ file: 'src/main.c', items: refs }],
              references: refs,
            };
          })(),
          goToDefinition,
          findReferences,
          getHoverLinkRange: () => null,
          getSymbolHoverInfo: () => null,
          getCompletions: () => null,
          selectReference,
          closeReferencesPeek,
          onCursorChange,
        }}
      />,
    );

    const cmContent = screen.getByTestId('codemirror-editor').querySelector('.cm-content')!;
    fireEvent.keyDown(cmContent, { key: 'F12', code: 'F12', bubbles: true, cancelable: true });
    expect(goToDefinition).toHaveBeenCalledWith('src/main.c', expect.any(Number));

    fireEvent.keyDown(cmContent, { key: 'F12', code: 'F12', shiftKey: true, bubbles: true, cancelable: true });
    expect(findReferences).toHaveBeenCalledWith('src/main.c', expect.any(Number));

    expect(onCursorChange).toHaveBeenCalledWith('src/main.c', 2, 18);

    const peekItem0 = screen.getByTestId('peek-item-0');
    expect(screen.getByTestId('peek-item-1')).toBeInTheDocument();
    fireEvent.click(peekItem0);
    expect(selectReference).toHaveBeenCalledWith(
      expect.objectContaining({ file: 'src/main.c', line: 1, column: 6 }),
    );

    fireEvent.click(screen.getByTestId('peek-close-btn'));
    expect(closeReferencesPeek).toHaveBeenCalledTimes(1);
  });

  it('renders .md tabs with MarkdownFileEditor in 2-pane split alongside C files and switches to Raw on jumpToLocation', () => {
    const onCodeChange = vi.fn();
    const { rerender } = render(
      <PaneWorkspace
        editorLayout={{
          primaryPane: {
            tabs: [{ kind: 'file', path: 'docs/memo.md' }],
            activeTabIndex: 0,
          },
          secondaryPane: {
            tabs: [{ kind: 'file', path: 'src/main.c' }],
            activeTabIndex: 0,
          },
          activePane: 'primary',
          splitRatio: 0.5,
        }}
        playerFiles={[
          { path: 'docs/memo.md', content: '# Memo\n\nLine three target\n', mtimeSeq: 1 },
          { path: 'src/main.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 1 },
        ]}
        dirtyPaths={new Set()}
        activeStageId="1-4"
        simStatus="idle"
        displayedSnapshot={INITIAL_SIM_SNAPSHOT}
        isSnapshotCursorActive={false}
        breakpoints={[]}
        jumpToLocation={null}
        onUpdateLayout={vi.fn()}
        onCodeChange={onCodeChange}
        onToggleBreakpoint={vi.fn()}
        onDebugContinue={vi.fn()}
        onDebugStepOver={vi.fn()}
        onDebugStepInto={vi.fn()}
        onDebugStepInstruction={vi.fn()}
        onOpenManualSection={vi.fn()}
        onPopOutTab={vi.fn()}
      />,
    );

    const primaryPane = screen.getByTestId('editor-pane-primary');
    const secondaryPane = screen.getByTestId('editor-pane-secondary');
    expect(within(primaryPane).getByTestId('markdown-file-editor')).toHaveAttribute(
      'data-editor-mode',
      'wysiwyg',
    );
    expect(within(secondaryPane).getByTestId('codemirror-editor')).toBeInTheDocument();

    // Jump to line 3 in docs/memo.md -> switches MarkdownFileEditor to Raw mode
    rerender(
      <PaneWorkspace
        editorLayout={{
          primaryPane: {
            tabs: [{ kind: 'file', path: 'docs/memo.md' }],
            activeTabIndex: 0,
          },
          secondaryPane: {
            tabs: [{ kind: 'file', path: 'src/main.c' }],
            activeTabIndex: 0,
          },
          activePane: 'primary',
          splitRatio: 0.5,
        }}
        playerFiles={[
          { path: 'docs/memo.md', content: '# Memo\n\nLine three target\n', mtimeSeq: 1 },
          { path: 'src/main.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 1 },
        ]}
        dirtyPaths={new Set()}
        activeStageId="1-4"
        simStatus="idle"
        displayedSnapshot={INITIAL_SIM_SNAPSHOT}
        isSnapshotCursorActive={false}
        breakpoints={[]}
        jumpToLocation={{ line: 3, column: 6, seq: 1, filePath: 'docs/memo.md' }}
        onUpdateLayout={vi.fn()}
        onCodeChange={onCodeChange}
        onToggleBreakpoint={vi.fn()}
        onDebugContinue={vi.fn()}
        onDebugStepOver={vi.fn()}
        onDebugStepInto={vi.fn()}
        onDebugStepInstruction={vi.fn()}
        onOpenManualSection={vi.fn()}
        onPopOutTab={vi.fn()}
      />,
    );

    expect(within(primaryPane).getByTestId('markdown-file-editor')).toHaveAttribute(
      'data-editor-mode',
      'raw',
    );
    expect(within(primaryPane).getByTestId('codemirror-editor')).toHaveAttribute(
      'data-cursor-line',
      '3',
    );
  });
});
