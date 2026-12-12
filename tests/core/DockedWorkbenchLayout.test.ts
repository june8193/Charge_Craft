import { describe, expect, it } from 'vitest';
import {
  clampDockedWorkbenchLayout,
  closeEditorTab,
  collapseSecondaryEditorPane,
  createDefaultDockedWorkbenchLayout,
  mergeEditorPanesSelectingTab,
  moveEditorTabToPane,
  openEditorTab,
  openSideBySideEditorTabs,
  removeFilesFromDockedLayout,
  renameFilesInDockedLayout,
  reorderEditorTab,
  resetEditorToTab,
  selectBottomPanelTab,
  selectEditorTab,
  setActiveEditorPane,
  setBottomPanelHeight,
  setBottomPanelSplitRatio,
  setEditorSplitRatio,
  setLeftSidebarWidth,
  setRightSidebarWidth,
  splitEditorPane,
  splitEditorPaneByDrop,
  toggleActivityBarView,
  toggleBottomPanel,
  toggleBottomPanelMaximize,
  toggleBottomPanelSplitWatch,
  toggleLeftSidebar,
  toggleRightSidebar,
  type DockedWorkbenchLayout,
} from '../../src/core/persistence/DockedWorkbenchLayout';

describe('DockedWorkbenchLayout', () => {
  it('creates default docked layout with left/right sidebars, bottom panel, and single-pane editor', () => {
    const layout = createDefaultDockedWorkbenchLayout({ width: 1440, height: 900 });

    expect(layout.schemaVersion).toBe(2);
    expect(layout.activeMode).toBe('lab');
    expect(layout.activeStageId).toBe('0-1');

    expect(layout.leftSidebar).toEqual({
      view: 'briefing',
      isOpen: true,
      width: 260,
    });
    expect(layout.rightSidebar).toEqual({
      isOpen: true,
      width: 340,
    });
    expect(layout.bottomPanel).toEqual({
      isOpen: false,
      isMaximized: false,
      height: 240,
      activeTab: 'diag',
      isSplitWatchOpen: false,
      splitRatio: 0.5,
    });
    expect(layout.editor).toEqual({
      primaryPane: {
        tabs: [{ kind: 'file', path: 'src/main.c' }],
        activeTabIndex: 0,
      },
      secondaryPane: null,
      activePane: 'primary',
      splitRatio: 0.5,
    });
  });

  it('clamps sidebar widths, bottom panel height, and split ratios within viewport bounds', () => {
    const base = createDefaultDockedWorkbenchLayout({ width: 1440, height: 900 });
    const extreme: DockedWorkbenchLayout = {
      ...base,
      leftSidebar: { ...base.leftSidebar, width: 999 },
      rightSidebar: { ...base.rightSidebar, width: 50 },
      bottomPanel: {
        ...base.bottomPanel,
        height: 999,
        splitRatio: 0.95,
      },
      editor: {
        ...base.editor,
        splitRatio: 0.05,
      },
    };

    const clamped = clampDockedWorkbenchLayout(extreme, { width: 1000, height: 600 });

    // leftSidebar: 180 ~ min(480, 1000 * 0.4) = 400
    expect(clamped.leftSidebar.width).toBe(400);
    // rightSidebar: 240 ~ min(520, 1000 * 0.45) = 450
    expect(clamped.rightSidebar.width).toBe(240);
    // bottomPanel: 120 ~ min(480, 600 * 0.6) = 360
    expect(clamped.bottomPanel.height).toBe(360);
    // bottomPanel.splitRatio: 0.3 ~ 0.7
    expect(clamped.bottomPanel.splitRatio).toBe(0.7);
    // editor.splitRatio: 0.25 ~ 0.75
    expect(clamped.editor.splitRatio).toBe(0.25);
  });

  it('clamps lower bounds for leftSidebar, bottomPanel, and upper bound for rightSidebar', () => {
    const base = createDefaultDockedWorkbenchLayout({ width: 1440, height: 900 });
    const extreme: DockedWorkbenchLayout = {
      ...base,
      leftSidebar: { ...base.leftSidebar, width: 10 },
      rightSidebar: { ...base.rightSidebar, width: 900 },
      bottomPanel: {
        ...base.bottomPanel,
        height: 10,
        splitRatio: 0.1,
      },
      editor: {
        ...base.editor,
        splitRatio: 0.99,
      },
    };

    const clamped = clampDockedWorkbenchLayout(extreme, { width: 1440, height: 900 });

    expect(clamped.leftSidebar.width).toBe(180);
    expect(clamped.rightSidebar.width).toBe(520);
    expect(clamped.bottomPanel.height).toBe(120);
    expect(clamped.bottomPanel.splitRatio).toBe(0.3);
    expect(clamped.editor.splitRatio).toBe(0.75);
  });

  it('toggles activity bar views, collapses active view on re-click, and resizes sidebars', () => {
    const viewport = { width: 1440, height: 900 };
    let layout = createDefaultDockedWorkbenchLayout(viewport);

    // Clicking active 'briefing' collapses left sidebar
    layout = toggleActivityBarView(layout, 'briefing', viewport);
    expect(layout.leftSidebar.isOpen).toBe(false);
    expect(layout.leftSidebar.view).toBe('briefing');

    // Clicking 'briefing' again re-opens it
    layout = toggleActivityBarView(layout, 'briefing', viewport);
    expect(layout.leftSidebar.isOpen).toBe(true);
    expect(layout.leftSidebar.view).toBe('briefing');

    // Clicking 'explorer' switches view and keeps it open
    layout = toggleActivityBarView(layout, 'explorer', viewport);
    expect(layout.leftSidebar.isOpen).toBe(true);
    expect(layout.leftSidebar.view).toBe('explorer');

    // Clicking 'docs' while collapsed switches view and opens
    layout = toggleLeftSidebar(layout, viewport);
    expect(layout.leftSidebar.isOpen).toBe(false);
    layout = toggleActivityBarView(layout, 'docs', viewport);
    expect(layout.leftSidebar.isOpen).toBe(true);
    expect(layout.leftSidebar.view).toBe('docs');

    // Sidebar resizing & right sidebar toggle
    layout = setLeftSidebarWidth(layout, 420, viewport);
    expect(layout.leftSidebar.width).toBe(420);
    layout = setRightSidebarWidth(layout, 400, viewport);
    expect(layout.rightSidebar.width).toBe(400);
    layout = toggleRightSidebar(layout, viewport);
    expect(layout.rightSidebar.isOpen).toBe(false);
  });

  it('manages bottom panel open/maximize/height/tabs and enforces scope lock on split watch', () => {
    const viewport = { width: 1440, height: 900 };
    let layout = createDefaultDockedWorkbenchLayout(viewport);

    // Toggle open & resize
    layout = toggleBottomPanel(layout, viewport);
    expect(layout.bottomPanel.isOpen).toBe(true);
    layout = setBottomPanelHeight(layout, 320, viewport);
    expect(layout.bottomPanel.height).toBe(320);

    // Maximize when closed opens it
    layout = toggleBottomPanel(layout, viewport);
    expect(layout.bottomPanel.isOpen).toBe(false);
    layout = toggleBottomPanelMaximize(layout, viewport);
    expect(layout.bottomPanel.isOpen).toBe(true);
    expect(layout.bottomPanel.isMaximized).toBe(true);

    // Scope locked (e.g. stage 1-1): selecting 'scope' falls back to 'diag' and split watch is blocked
    layout = selectBottomPanelTab(layout, 'scope', viewport, { isScopeUnlocked: false });
    expect(layout.bottomPanel.activeTab).toBe('diag');
    layout = toggleBottomPanelSplitWatch(layout, viewport, { isScopeUnlocked: false });
    expect(layout.bottomPanel.isSplitWatchOpen).toBe(false);

    // Scope unlocked: selecting 'scope' works and split watch toggles with clamped ratio
    layout = selectBottomPanelTab(layout, 'scope', viewport, { isScopeUnlocked: true });
    expect(layout.bottomPanel.activeTab).toBe('scope');
    layout = toggleBottomPanelSplitWatch(layout, viewport, { isScopeUnlocked: true });
    expect(layout.bottomPanel.isSplitWatchOpen).toBe(true);
    layout = setBottomPanelSplitRatio(layout, 0.85, viewport);
    expect(layout.bottomPanel.splitRatio).toBe(0.7);

    // Selecting a single tab exits split watch so the selected tab is visible
    layout = selectBottomPanelTab(layout, 'diag', viewport, { isScopeUnlocked: true });
    expect(layout.bottomPanel.activeTab).toBe('diag');
    expect(layout.bottomPanel.isSplitWatchOpen).toBe(false);
  });

  it('opens, focuses, reorders, and splits editor tabs without duplicates', () => {
    const viewport = { width: 1440, height: 900 };
    let layout = createDefaultDockedWorkbenchLayout(viewport);

    // Open two more tabs (file + doc)
    layout = openEditorTab(layout, { kind: 'file', path: 'include/gpio.h' }, viewport);
    layout = openEditorTab(
      layout,
      { kind: 'doc', tab: 'datasheet', sectionId: 'gpio-regs' },
      viewport,
    );
    expect(layout.editor.primaryPane.tabs).toHaveLength(3);
    expect(layout.editor.primaryPane.activeTabIndex).toBe(2);

    // Re-opening existing tab focuses it instead of duplicating
    layout = openEditorTab(layout, { kind: 'file', path: 'src/main.c' }, viewport);
    expect(layout.editor.primaryPane.tabs).toHaveLength(3);
    expect(layout.editor.primaryPane.activeTabIndex).toBe(0);

    // Reorder active tab from index 0 to index 2 -> activeTabIndex follows to 2
    layout = reorderEditorTab(layout, 'primary', 0, 2, viewport);
    expect(layout.editor.primaryPane.tabs.map((t) => (t.kind === 'file' ? t.path : t.sectionId))).toEqual([
      'include/gpio.h',
      'gpio-regs',
      'src/main.c',
    ]);
    expect(layout.editor.primaryPane.activeTabIndex).toBe(2);

    // Split active tab into secondary pane and clamp editor splitRatio
    layout = splitEditorPane(layout, viewport);
    expect(layout.editor.secondaryPane).not.toBeNull();
    expect(layout.editor.activePane).toBe('secondary');
    expect(layout.editor.secondaryPane?.tabs).toEqual([{ kind: 'file', path: 'src/main.c' }]);

    layout = setEditorSplitRatio(layout, 0.1, viewport);
    expect(layout.editor.splitRatio).toBe(0.25);

    // Select tab & switch active pane
    layout = selectEditorTab(layout, 'primary', 0, viewport);
    expect(layout.editor.activePane).toBe('primary');
    expect(layout.editor.primaryPane.activeTabIndex).toBe(0);
    layout = setActiveEditorPane(layout, 'secondary', viewport);
    expect(layout.editor.activePane).toBe('secondary');

    // Collapse secondary pane merges unique tabs back into primary
    layout = openEditorTab(layout, { kind: 'file', path: 'src/uart.c' }, viewport, 'secondary');
    layout = collapseSecondaryEditorPane(layout, viewport);
    expect(layout.editor.secondaryPane).toBeNull();
    expect(layout.editor.activePane).toBe('primary');
    expect(layout.editor.primaryPane.tabs.some((t) => t.kind === 'file' && t.path === 'src/uart.c')).toBe(
      true,
    );
  });

  it('enforces 2-pane collapse and promotion invariants on cross-pane move and close', () => {
    const viewport = { width: 1440, height: 900 };
    let layout = createDefaultDockedWorkbenchLayout(viewport);
    layout = openEditorTab(layout, { kind: 'file', path: 'include/gpio.h' }, viewport);

    // Move 'include/gpio.h' from primary to new secondary pane
    layout = moveEditorTabToPane(layout, 'primary', 1, 'secondary', undefined, viewport);
    expect(layout.editor.primaryPane.tabs).toEqual([{ kind: 'file', path: 'src/main.c' }]);
    expect(layout.editor.secondaryPane?.tabs).toEqual([{ kind: 'file', path: 'include/gpio.h' }]);
    expect(layout.editor.activePane).toBe('secondary');

    // Closing last tab in secondary pane collapses secondaryPane to null
    layout = closeEditorTab(layout, 'secondary', 0, viewport);
    expect(layout.editor.secondaryPane).toBeNull();
    expect(layout.editor.activePane).toBe('primary');
    expect(layout.editor.primaryPane.tabs).toEqual([{ kind: 'file', path: 'src/main.c' }]);

    // Split again, then close last tab in primary -> secondary promotes to primary!
    layout = openEditorTab(layout, { kind: 'file', path: 'include/gpio.h' }, viewport, 'secondary');
    expect(layout.editor.secondaryPane?.tabs).toEqual([{ kind: 'file', path: 'include/gpio.h' }]);
    layout = closeEditorTab(layout, 'primary', 0, viewport);
    expect(layout.editor.secondaryPane).toBeNull();
    expect(layout.editor.activePane).toBe('primary');
    expect(layout.editor.primaryPane.tabs).toEqual([{ kind: 'file', path: 'include/gpio.h' }]);
  });

  it('atomically renames and removes multiple files across primary and secondary panes', () => {
    const viewport = { width: 1440, height: 900 };
    let layout = createDefaultDockedWorkbenchLayout(viewport);
    layout = openEditorTab(layout, { kind: 'file', path: 'src/drivers/pwm.c' }, viewport, 'primary');
    layout = openEditorTab(layout, { kind: 'file', path: 'src/drivers/adc.c' }, viewport, 'secondary');

    layout = renameFilesInDockedLayout(
      layout,
      [
        { oldPath: 'src/drivers/pwm.c', newPath: 'src/periph/pwm.c' },
        { oldPath: 'src/drivers/adc.c', newPath: 'src/periph/adc.c' },
      ],
      viewport,
    );
    expect(layout.editor.primaryPane.tabs).toEqual([
      { kind: 'file', path: 'src/main.c' },
      { kind: 'file', path: 'src/periph/pwm.c' },
    ]);
    expect(layout.editor.secondaryPane?.tabs).toEqual([
      { kind: 'file', path: 'src/periph/adc.c' },
    ]);

    layout = removeFilesFromDockedLayout(
      layout,
      ['src/periph/pwm.c', 'src/periph/adc.c'],
      'src/main.c',
      viewport,
    );
    expect(layout.editor.primaryPane.tabs).toEqual([{ kind: 'file', path: 'src/main.c' }]);
    expect(layout.editor.secondaryPane).toBeNull();
  });

  it('opens code and datasheet tabs side-by-side without duplicates and merges back to the selected tab', () => {
    const viewport = { width: 1440, height: 900 };
    const mainTab = { kind: 'file', path: 'src/main.c' } as const;
    const gpioDocTab = { kind: 'doc', tab: 'datasheet', sectionId: 'mcu-gpio' } as const;

    // Start with mcu-gpio open in primary pane alongside main.c
    let layout = createDefaultDockedWorkbenchLayout(viewport);
    layout = openEditorTab(layout, gpioDocTab, viewport);
    expect(layout.editor.primaryPane.tabs).toEqual([mainTab, gpioDocTab]);
    expect(layout.editor.primaryPane.activeTabIndex).toBe(1);

    // Split side-by-side: primary = main.c, secondary = mcu-gpio, activePane = secondary
    layout = openSideBySideEditorTabs(layout, mainTab, gpioDocTab, viewport, 'secondary');
    expect(layout.editor.primaryPane.tabs).toEqual([mainTab]);
    expect(layout.editor.primaryPane.activeTabIndex).toBe(0);
    expect(layout.editor.secondaryPane?.tabs).toEqual([gpioDocTab]);
    expect(layout.editor.secondaryPane?.activeTabIndex).toBe(0);
    expect(layout.editor.activePane).toBe('secondary');

    // Merge back while keeping mcu-gpio active (Step 4 behavior)
    const mergedForDoc = mergeEditorPanesSelectingTab(layout, gpioDocTab, viewport);
    expect(mergedForDoc.editor.secondaryPane).toBeNull();
    expect(mergedForDoc.editor.activePane).toBe('primary');
    expect(mergedForDoc.editor.primaryPane.tabs).toEqual([mainTab, gpioDocTab]);
    expect(mergedForDoc.editor.primaryPane.activeTabIndex).toBe(1);

    // Merge back while keeping src/main.c active (Step 5 behavior)
    const mergedForCode = mergeEditorPanesSelectingTab(layout, mainTab, viewport);
    expect(mergedForCode.editor.secondaryPane).toBeNull();
    expect(mergedForCode.editor.activePane).toBe('primary');
    expect(mergedForCode.editor.primaryPane.tabs).toEqual([mainTab, gpioDocTab]);
    expect(mergedForCode.editor.primaryPane.activeTabIndex).toBe(0);
  });

  it('splits single pane by drop direction for multi-tab and single-tab layouts', () => {
    const viewport = { width: 1440, height: 900 };
    const mainTab = { kind: 'file', path: 'src/main.c' } as const;
    const gpioTab = { kind: 'file', path: 'include/gpio.h' } as const;
    const uartTab = { kind: 'file', path: 'src/uart.c' } as const;

    // Single-tab duplicate split: right drop activates secondary
    const singleTabLayout = createDefaultDockedWorkbenchLayout(viewport);
    const singleRight = splitEditorPaneByDrop(singleTabLayout, 'primary', 0, 'right', viewport);
    expect(singleRight.editor.primaryPane.tabs).toEqual([mainTab]);
    expect(singleRight.editor.secondaryPane?.tabs).toEqual([mainTab]);
    expect(singleRight.editor.activePane).toBe('secondary');

    // Single-tab duplicate split: left drop activates primary
    const singleLeft = splitEditorPaneByDrop(singleTabLayout, 'primary', 0, 'left', viewport);
    expect(singleLeft.editor.primaryPane.tabs).toEqual([mainTab]);
    expect(singleLeft.editor.secondaryPane?.tabs).toEqual([mainTab]);
    expect(singleLeft.editor.activePane).toBe('primary');

    // Multi-tab split: right drop moves dragged tab to secondary, remaining stay in primary
    let multiTabLayout = openEditorTab(singleTabLayout, gpioTab, viewport);
    multiTabLayout = openEditorTab(multiTabLayout, uartTab, viewport);
    const multiRight = splitEditorPaneByDrop(multiTabLayout, 'primary', 1, 'right', viewport);
    expect(multiRight.editor.primaryPane.tabs).toEqual([mainTab, uartTab]);
    expect(multiRight.editor.secondaryPane?.tabs).toEqual([gpioTab]);
    expect(multiRight.editor.activePane).toBe('secondary');

    // Multi-tab split: left drop isolates dragged tab in primary and moves remaining tabs to secondary
    const multiLeft = splitEditorPaneByDrop(multiTabLayout, 'primary', 1, 'left', viewport);
    expect(multiLeft.editor.primaryPane.tabs).toEqual([gpioTab]);
    expect(multiLeft.editor.primaryPane.activeTabIndex).toBe(0);
    expect(multiLeft.editor.secondaryPane?.tabs).toEqual([mainTab, uartTab]);
    expect(multiLeft.editor.activePane).toBe('primary');

    // Already 2-pane: preserves 2-pane collapse/promotion invariants
    const promoted = splitEditorPaneByDrop(multiRight, 'secondary', 0, 'left', viewport);
    expect(promoted.editor.primaryPane.tabs).toEqual([mainTab, uartTab, gpioTab]);
    expect(promoted.editor.secondaryPane).toBeNull();
    expect(promoted.editor.activePane).toBe('primary');
  });

  it('resets editor to a single pane with only the given tab while preserving splitRatio and non-editor layout', () => {
    const viewport = { width: 1440, height: 900 };
    let layout = createDefaultDockedWorkbenchLayout(viewport);
    layout = openEditorTab(layout, { kind: 'file', path: 'include/bit_utils.h' }, viewport);
    layout = openEditorTab(layout, { kind: 'doc', tab: 'datasheet', sectionId: 'mcu-gpio' }, viewport, 'secondary');
    layout = setEditorSplitRatio(layout, 0.62, viewport);
    layout = toggleBottomPanel(layout, viewport);
    layout = { ...layout, activeStageId: '1-1', activeMode: 'tech_tree' };

    const reset = resetEditorToTab(layout, { kind: 'file', path: 'include/hal/board_defs.h' }, viewport);

    expect(reset.editor).toEqual({
      primaryPane: {
        tabs: [{ kind: 'file', path: 'include/hal/board_defs.h' }],
        activeTabIndex: 0,
      },
      secondaryPane: null,
      activePane: 'primary',
      splitRatio: 0.62,
    });
    expect(reset.bottomPanel.isOpen).toBe(true);
    expect(reset.activeStageId).toBe('1-1');
    expect(reset.activeMode).toBe('tech_tree');
  });
});
