import { DEFAULT_STAGE_ID } from '../curriculum/curriculumData';

export interface ViewportSize {
  width: number;
  height: number;
}

export type WorkbenchMode = 'lab' | 'build_pipeline' | 'tech_tree';

export type LeftSidebarView = 'explorer' | 'search' | 'briefing' | 'docs';
export type BottomPanelTab = 'scope' | 'diag' | 'watch' | 'raw' | 'preprocessed' | 'uart0' | 'canfd' | 'plc-v2g';
export type EditorDocTab = 'datasheet' | 'iec61851' | 'c_build' | 'concepts';

export type EditorTabKind =
  | { kind: 'file'; path: string }
  | { kind: 'doc'; tab: EditorDocTab; sectionId: string };

export interface EditorPaneState {
  tabs: EditorTabKind[];
  activeTabIndex: number;
}

export type EditorPaneId = 'primary' | 'secondary';
export type EditorSplitDirection = 'left' | 'right';

export interface DockedWorkbenchLayout {
  schemaVersion: 2;
  activeMode: WorkbenchMode;
  activeStageId?: string;
  leftSidebar: {
    view: LeftSidebarView;
    isOpen: boolean;
    width: number;
  };
  rightSidebar: {
    isOpen: boolean;
    width: number;
  };
  bottomPanel: {
    isOpen: boolean;
    isMaximized: boolean;
    height: number;
    activeTab: BottomPanelTab;
    isSplitWatchOpen: boolean;
    splitRatio: number; // 0.3 ~ 0.7 (Oscilloscope : Watch & MMIO)
  };
  editor: {
    primaryPane: EditorPaneState;
    secondaryPane: EditorPaneState | null;
    activePane: EditorPaneId;
    splitRatio: number; // 0.25 ~ 0.75
  };
}

const LEFT_SIDEBAR_MIN_WIDTH = 180;
const LEFT_SIDEBAR_MAX_WIDTH = 480;
export const LEFT_SIDEBAR_DEFAULT_WIDTH = 260;
const LEFT_SIDEBAR_MAX_VIEWPORT_RATIO = 0.4;

const RIGHT_SIDEBAR_MIN_WIDTH = 240;
const RIGHT_SIDEBAR_MAX_WIDTH = 520;
export const RIGHT_SIDEBAR_DEFAULT_WIDTH = 340;
const RIGHT_SIDEBAR_MAX_VIEWPORT_RATIO = 0.45;

const BOTTOM_PANEL_MIN_HEIGHT = 120;
const BOTTOM_PANEL_MAX_HEIGHT = 480;
export const BOTTOM_PANEL_DEFAULT_HEIGHT = 240;
const BOTTOM_PANEL_MAX_VIEWPORT_RATIO = 0.6;

const BOTTOM_SPLIT_MIN_RATIO = 0.3;
const BOTTOM_SPLIT_MAX_RATIO = 0.7;
const DEFAULT_SPLIT_RATIO = 0.5;

const EDITOR_SPLIT_MIN_RATIO = 0.25;
const EDITOR_SPLIT_MAX_RATIO = 0.75;

function clampNumber(value: number, min: number, max: number): number {
  if (max < min) {
    return min;
  }
  return Math.min(Math.max(value, min), max);
}

function clampRatio(
  ratio: number | undefined,
  min: number,
  max: number,
  fallback = DEFAULT_SPLIT_RATIO,
): number {
  if (typeof ratio !== 'number' || !Number.isFinite(ratio)) {
    return fallback;
  }
  return clampNumber(ratio, min, max);
}

function clampDimension(
  value: number,
  minLimit: number,
  maxLimit: number,
  viewportSpan: number,
  maxViewportRatio: number,
  fallback: number,
): number {
  const safeSpan = Math.max(1, Math.floor(viewportSpan));
  const maxAllowed = Math.max(1, Math.min(maxLimit, Math.floor(safeSpan * maxViewportRatio)));
  const minAllowed = Math.min(minLimit, maxAllowed);
  const raw = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
  return clampNumber(raw, minAllowed, maxAllowed);
}

export function clampLeftSidebarWidth(width: number, viewport: ViewportSize): number {
  return clampDimension(
    width,
    LEFT_SIDEBAR_MIN_WIDTH,
    LEFT_SIDEBAR_MAX_WIDTH,
    viewport.width,
    LEFT_SIDEBAR_MAX_VIEWPORT_RATIO,
    LEFT_SIDEBAR_DEFAULT_WIDTH,
  );
}

export function clampRightSidebarWidth(width: number, viewport: ViewportSize): number {
  return clampDimension(
    width,
    RIGHT_SIDEBAR_MIN_WIDTH,
    RIGHT_SIDEBAR_MAX_WIDTH,
    viewport.width,
    RIGHT_SIDEBAR_MAX_VIEWPORT_RATIO,
    RIGHT_SIDEBAR_DEFAULT_WIDTH,
  );
}

export function clampBottomPanelHeight(height: number, viewport: ViewportSize): number {
  return clampDimension(
    height,
    BOTTOM_PANEL_MIN_HEIGHT,
    BOTTOM_PANEL_MAX_HEIGHT,
    viewport.height,
    BOTTOM_PANEL_MAX_VIEWPORT_RATIO,
    BOTTOM_PANEL_DEFAULT_HEIGHT,
  );
}

export function clampBottomSplitRatio(ratio?: number): number {
  return clampRatio(ratio, BOTTOM_SPLIT_MIN_RATIO, BOTTOM_SPLIT_MAX_RATIO);
}

export function clampEditorSplitRatio(ratio?: number): number {
  return clampRatio(ratio, EDITOR_SPLIT_MIN_RATIO, EDITOR_SPLIT_MAX_RATIO);
}

function normalizeEditorPane(pane: EditorPaneState): EditorPaneState {
  const tabs = [...pane.tabs];
  if (tabs.length === 0) {
    return { tabs: [], activeTabIndex: -1 };
  }
  const activeTabIndex = clampNumber(Math.floor(pane.activeTabIndex), 0, tabs.length - 1);
  return { tabs, activeTabIndex };
}

export function clampDockedWorkbenchLayout(
  layout: DockedWorkbenchLayout,
  viewport: ViewportSize,
): DockedWorkbenchLayout {
  let primaryPane = normalizeEditorPane(layout.editor.primaryPane);
  let secondaryPane = layout.editor.secondaryPane
    ? normalizeEditorPane(layout.editor.secondaryPane)
    : null;
  let activePane: EditorPaneId = layout.editor.activePane === 'secondary' ? 'secondary' : 'primary';

  // Enforce 2-pane collapse/promotion invariants
  if (secondaryPane && secondaryPane.tabs.length === 0) {
    secondaryPane = null;
  }
  if (primaryPane.tabs.length === 0 && secondaryPane && secondaryPane.tabs.length > 0) {
    primaryPane = secondaryPane;
    secondaryPane = null;
    activePane = 'primary';
  }
  if (!secondaryPane) {
    activePane = 'primary';
  }

  return {
    ...layout,
    schemaVersion: 2,
    activeStageId: layout.activeStageId ?? DEFAULT_STAGE_ID,
    leftSidebar: {
      ...layout.leftSidebar,
      width: clampLeftSidebarWidth(layout.leftSidebar.width, viewport),
    },
    rightSidebar: {
      ...layout.rightSidebar,
      width: clampRightSidebarWidth(layout.rightSidebar.width, viewport),
    },
    bottomPanel: {
      ...layout.bottomPanel,
      height: clampBottomPanelHeight(layout.bottomPanel.height, viewport),
      splitRatio: clampBottomSplitRatio(layout.bottomPanel.splitRatio),
    },
    editor: {
      primaryPane,
      secondaryPane,
      activePane,
      splitRatio: clampEditorSplitRatio(layout.editor.splitRatio),
    },
  };
}

export function createDefaultDockedWorkbenchLayout(
  viewport: ViewportSize,
): DockedWorkbenchLayout {
  const defaultLayout: DockedWorkbenchLayout = {
    schemaVersion: 2,
    activeMode: 'lab',
    activeStageId: DEFAULT_STAGE_ID,
    leftSidebar: {
      view: 'briefing',
      isOpen: true,
      width: LEFT_SIDEBAR_DEFAULT_WIDTH,
    },
    rightSidebar: {
      isOpen: true,
      width: RIGHT_SIDEBAR_DEFAULT_WIDTH,
    },
    bottomPanel: {
      isOpen: false,
      isMaximized: false,
      height: BOTTOM_PANEL_DEFAULT_HEIGHT,
      activeTab: 'diag',
      isSplitWatchOpen: false,
      splitRatio: DEFAULT_SPLIT_RATIO,
    },
    editor: {
      primaryPane: {
        tabs: [{ kind: 'file', path: 'src/main.c' }],
        activeTabIndex: 0,
      },
      secondaryPane: null,
      activePane: 'primary',
      splitRatio: DEFAULT_SPLIT_RATIO,
    },
  };

  return clampDockedWorkbenchLayout(defaultLayout, viewport);
}

export function toggleActivityBarView(
  layout: DockedWorkbenchLayout,
  view: LeftSidebarView,
  viewport: ViewportSize,
): DockedWorkbenchLayout {
  const isSameOpenView = layout.leftSidebar.isOpen && layout.leftSidebar.view === view;
  return clampDockedWorkbenchLayout(
    {
      ...layout,
      leftSidebar: {
        ...layout.leftSidebar,
        view,
        isOpen: !isSameOpenView,
      },
    },
    viewport,
  );
}

export function openLeftSidebarView(
  layout: DockedWorkbenchLayout,
  view: LeftSidebarView,
  viewport: ViewportSize,
): DockedWorkbenchLayout {
  return clampDockedWorkbenchLayout(
    {
      ...layout,
      leftSidebar: {
        ...layout.leftSidebar,
        view,
        isOpen: true,
      },
    },
    viewport,
  );
}

export function toggleLeftSidebar(
  layout: DockedWorkbenchLayout,
  viewport: ViewportSize,
): DockedWorkbenchLayout {
  return clampDockedWorkbenchLayout(
    {
      ...layout,
      leftSidebar: {
        ...layout.leftSidebar,
        isOpen: !layout.leftSidebar.isOpen,
      },
    },
    viewport,
  );
}

export function setLeftSidebarWidth(
  layout: DockedWorkbenchLayout,
  width: number,
  viewport: ViewportSize,
): DockedWorkbenchLayout {
  return clampDockedWorkbenchLayout(
    {
      ...layout,
      leftSidebar: {
        ...layout.leftSidebar,
        width,
      },
    },
    viewport,
  );
}

export function toggleRightSidebar(
  layout: DockedWorkbenchLayout,
  viewport: ViewportSize,
): DockedWorkbenchLayout {
  return clampDockedWorkbenchLayout(
    {
      ...layout,
      rightSidebar: {
        ...layout.rightSidebar,
        isOpen: !layout.rightSidebar.isOpen,
      },
    },
    viewport,
  );
}

export function setRightSidebarWidth(
  layout: DockedWorkbenchLayout,
  width: number,
  viewport: ViewportSize,
): DockedWorkbenchLayout {
  return clampDockedWorkbenchLayout(
    {
      ...layout,
      rightSidebar: {
        ...layout.rightSidebar,
        width,
      },
    },
    viewport,
  );
}

export function toggleBottomPanel(
  layout: DockedWorkbenchLayout,
  viewport: ViewportSize,
): DockedWorkbenchLayout {
  return clampDockedWorkbenchLayout(
    {
      ...layout,
      bottomPanel: {
        ...layout.bottomPanel,
        isOpen: !layout.bottomPanel.isOpen,
      },
    },
    viewport,
  );
}

export function toggleBottomPanelMaximize(
  layout: DockedWorkbenchLayout,
  viewport: ViewportSize,
): DockedWorkbenchLayout {
  const nextMaximized = !layout.bottomPanel.isMaximized;
  return clampDockedWorkbenchLayout(
    {
      ...layout,
      bottomPanel: {
        ...layout.bottomPanel,
        isOpen: nextMaximized ? true : layout.bottomPanel.isOpen,
        isMaximized: nextMaximized,
      },
    },
    viewport,
  );
}

export function setBottomPanelHeight(
  layout: DockedWorkbenchLayout,
  height: number,
  viewport: ViewportSize,
): DockedWorkbenchLayout {
  return clampDockedWorkbenchLayout(
    {
      ...layout,
      bottomPanel: {
        ...layout.bottomPanel,
        height,
      },
    },
    viewport,
  );
}

export interface BottomPanelUnlockOptions {
  isScopeUnlocked?: boolean;
}

export function selectBottomPanelTab(
  layout: DockedWorkbenchLayout,
  tab: BottomPanelTab,
  viewport: ViewportSize,
  options?: BottomPanelUnlockOptions,
): DockedWorkbenchLayout {
  const isScopeLocked = options?.isScopeUnlocked === false;
  const resolvedTab: BottomPanelTab = tab === 'scope' && isScopeLocked ? 'diag' : tab;
  return clampDockedWorkbenchLayout(
    {
      ...layout,
      bottomPanel: {
        ...layout.bottomPanel,
        isOpen: true,
        isSplitWatchOpen: false,
        activeTab: resolvedTab,
      },
    },
    viewport,
  );
}

export function toggleBottomPanelSplitWatch(
  layout: DockedWorkbenchLayout,
  viewport: ViewportSize,
  options?: BottomPanelUnlockOptions,
): DockedWorkbenchLayout {
  if (options?.isScopeUnlocked === false) {
    return clampDockedWorkbenchLayout(
      {
        ...layout,
        bottomPanel: {
          ...layout.bottomPanel,
          isSplitWatchOpen: false,
          activeTab: layout.bottomPanel.activeTab === 'scope' ? 'diag' : layout.bottomPanel.activeTab,
        },
      },
      viewport,
    );
  }
  const nextSplit = !layout.bottomPanel.isSplitWatchOpen;
  return clampDockedWorkbenchLayout(
    {
      ...layout,
      bottomPanel: {
        ...layout.bottomPanel,
        isOpen: nextSplit ? true : layout.bottomPanel.isOpen,
        isSplitWatchOpen: nextSplit,
      },
    },
    viewport,
  );
}

export function setBottomPanelSplitRatio(
  layout: DockedWorkbenchLayout,
  splitRatio: number,
  viewport: ViewportSize,
): DockedWorkbenchLayout {
  return clampDockedWorkbenchLayout(
    {
      ...layout,
      bottomPanel: {
        ...layout.bottomPanel,
        splitRatio,
      },
    },
    viewport,
  );
}

export function isSameEditorTab(a: EditorTabKind, b: EditorTabKind): boolean {
  if (a.kind === 'file' && b.kind === 'file') {
    return a.path === b.path;
  }
  if (a.kind === 'doc' && b.kind === 'doc') {
    return a.tab === b.tab && a.sectionId === b.sectionId;
  }
  return false;
}

function getPaneState(
  editor: DockedWorkbenchLayout['editor'],
  paneId: EditorPaneId,
): EditorPaneState | null {
  return paneId === 'primary' ? editor.primaryPane : editor.secondaryPane;
}

function withUpdatedPane(
  editor: DockedWorkbenchLayout['editor'],
  paneId: EditorPaneId,
  nextPane: EditorPaneState,
  activePane: EditorPaneId = editor.activePane,
): DockedWorkbenchLayout['editor'] {
  return paneId === 'primary'
    ? { ...editor, primaryPane: nextPane, activePane }
    : { ...editor, secondaryPane: nextPane, activePane };
}

function upsertTabInPane(pane: EditorPaneState, tab: EditorTabKind, insertAt?: number): EditorPaneState {
  const existingIndex = pane.tabs.findIndex((t) => isSameEditorTab(t, tab));
  if (existingIndex !== -1) {
    return { ...pane, activeTabIndex: existingIndex };
  }
  const nextTabs = [...pane.tabs];
  const targetIndex =
    insertAt === undefined ? nextTabs.length : clampNumber(Math.floor(insertAt), 0, nextTabs.length);
  nextTabs.splice(targetIndex, 0, tab);
  return { tabs: nextTabs, activeTabIndex: targetIndex };
}

function removeTabFromPane(pane: EditorPaneState, tabIndex: number): EditorPaneState {
  const nextTabs = pane.tabs.filter((_, idx) => idx !== tabIndex);
  if (nextTabs.length === 0) {
    return { tabs: [], activeTabIndex: -1 };
  }
  const nextActive =
    tabIndex < pane.activeTabIndex
      ? pane.activeTabIndex - 1
      : Math.min(pane.activeTabIndex, nextTabs.length - 1);
  return { tabs: nextTabs, activeTabIndex: nextActive };
}

export function openEditorTab(
  layout: DockedWorkbenchLayout,
  tab: EditorTabKind,
  viewport: ViewportSize,
  targetPane?: EditorPaneId,
): DockedWorkbenchLayout {
  if (targetPane === undefined) {
    const primaryIdx = layout.editor.primaryPane.tabs.findIndex((t) => isSameEditorTab(t, tab));
    const secondaryIdx = layout.editor.secondaryPane
      ? layout.editor.secondaryPane.tabs.findIndex((t) => isSameEditorTab(t, tab))
      : -1;
    if (layout.editor.activePane === 'secondary' && secondaryIdx !== -1 && layout.editor.secondaryPane) {
      return selectEditorTab(layout, 'secondary', secondaryIdx, viewport);
    }
    if (primaryIdx !== -1) {
      return selectEditorTab(layout, 'primary', primaryIdx, viewport);
    }
    if (secondaryIdx !== -1 && layout.editor.secondaryPane) {
      return selectEditorTab(layout, 'secondary', secondaryIdx, viewport);
    }
  }

  const paneId = targetPane ?? layout.editor.activePane;
  const existingPane = getPaneState(layout.editor, paneId);
  const nextPane = existingPane
    ? upsertTabInPane(existingPane, tab)
    : { tabs: [tab], activeTabIndex: 0 };

  return clampDockedWorkbenchLayout(
    {
      ...layout,
      editor: withUpdatedPane(layout.editor, paneId, nextPane, paneId),
    },
    viewport,
  );
}

export function selectEditorTab(
  layout: DockedWorkbenchLayout,
  paneId: EditorPaneId,
  tabIndex: number,
  viewport: ViewportSize,
): DockedWorkbenchLayout {
  const pane = getPaneState(layout.editor, paneId);
  if (!pane || pane.tabs.length === 0) {
    return layout;
  }
  const nextPane: EditorPaneState = {
    ...pane,
    activeTabIndex: clampNumber(Math.floor(tabIndex), 0, pane.tabs.length - 1),
  };
  return clampDockedWorkbenchLayout(
    {
      ...layout,
      editor: withUpdatedPane(layout.editor, paneId, nextPane, paneId),
    },
    viewport,
  );
}

export function setActiveEditorPane(
  layout: DockedWorkbenchLayout,
  paneId: EditorPaneId,
  viewport: ViewportSize,
): DockedWorkbenchLayout {
  if (paneId === 'secondary' && !layout.editor.secondaryPane) {
    return layout;
  }
  return clampDockedWorkbenchLayout(
    {
      ...layout,
      editor: {
        ...layout.editor,
        activePane: paneId,
      },
    },
    viewport,
  );
}

export function closeEditorTab(
  layout: DockedWorkbenchLayout,
  paneId: EditorPaneId,
  tabIndex: number,
  viewport: ViewportSize,
): DockedWorkbenchLayout {
  const pane = getPaneState(layout.editor, paneId);
  if (!pane || tabIndex < 0 || tabIndex >= pane.tabs.length) {
    return layout;
  }
  const nextPane = removeTabFromPane(pane, tabIndex);
  return clampDockedWorkbenchLayout(
    {
      ...layout,
      editor: withUpdatedPane(layout.editor, paneId, nextPane),
    },
    viewport,
  );
}

export function reorderEditorTab(
  layout: DockedWorkbenchLayout,
  paneId: EditorPaneId,
  fromIndex: number,
  toIndex: number,
  viewport: ViewportSize,
): DockedWorkbenchLayout {
  const pane = getPaneState(layout.editor, paneId);
  if (!pane || pane.tabs.length < 2) {
    return layout;
  }
  const safeFrom = clampNumber(Math.floor(fromIndex), 0, pane.tabs.length - 1);
  const safeTo = clampNumber(Math.floor(toIndex), 0, pane.tabs.length - 1);
  if (safeFrom === safeTo) {
    return layout;
  }

  const activeTab = pane.tabs[pane.activeTabIndex];
  const nextTabs = [...pane.tabs];
  const [moved] = nextTabs.splice(safeFrom, 1);
  nextTabs.splice(safeTo, 0, moved!);

  const nextActiveIndex = activeTab
    ? nextTabs.findIndex((t) => isSameEditorTab(t, activeTab))
    : 0;

  return clampDockedWorkbenchLayout(
    {
      ...layout,
      editor: withUpdatedPane(
        layout.editor,
        paneId,
        { tabs: nextTabs, activeTabIndex: Math.max(0, nextActiveIndex) },
        paneId,
      ),
    },
    viewport,
  );
}

export function moveEditorTabToPane(
  layout: DockedWorkbenchLayout,
  fromPane: EditorPaneId,
  fromIndex: number,
  toPane: EditorPaneId,
  toIndex: number | undefined,
  viewport: ViewportSize,
): DockedWorkbenchLayout {
  if (fromPane === toPane) {
    return toIndex === undefined
      ? layout
      : reorderEditorTab(layout, fromPane, fromIndex, toIndex, viewport);
  }

  const source = getPaneState(layout.editor, fromPane);
  if (!source || fromIndex < 0 || fromIndex >= source.tabs.length) {
    return layout;
  }

  const movingTab = source.tabs[fromIndex]!;
  // Moving the sole primary tab into a brand new secondary pane would immediately
  // promote secondary back to primary, so treat it as a no-op.
  if (fromPane === 'primary' && source.tabs.length === 1 && !layout.editor.secondaryPane) {
    return layout;
  }

  const nextSource = removeTabFromPane(source, fromIndex);
  const target = getPaneState(layout.editor, toPane);
  const nextTarget = target
    ? upsertTabInPane(target, movingTab, toIndex)
    : { tabs: [movingTab], activeTabIndex: 0 };

  const editorWithSource = withUpdatedPane(layout.editor, fromPane, nextSource, toPane);
  const editorWithBoth = withUpdatedPane(editorWithSource, toPane, nextTarget, toPane);

  return clampDockedWorkbenchLayout(
    {
      ...layout,
      editor: editorWithBoth,
    },
    viewport,
  );
}

export function splitEditorPane(
  layout: DockedWorkbenchLayout,
  viewport: ViewportSize,
  tabIndex?: number,
): DockedWorkbenchLayout {
  const sourcePane = layout.editor.primaryPane;
  if (sourcePane.tabs.length === 0) {
    return layout;
  }
  const resolvedIndex = clampNumber(
    Math.floor(tabIndex ?? sourcePane.activeTabIndex),
    0,
    sourcePane.tabs.length - 1,
  );
  const tab = sourcePane.tabs[resolvedIndex]!;
  return openEditorTab(layout, tab, viewport, 'secondary');
}

export function splitEditorPaneByDrop(
  layout: DockedWorkbenchLayout,
  fromPane: EditorPaneId,
  fromIndex: number,
  direction: EditorSplitDirection,
  viewport: ViewportSize,
): DockedWorkbenchLayout {
  const source = getPaneState(layout.editor, fromPane);
  if (!source || fromIndex < 0 || fromIndex >= source.tabs.length) {
    return layout;
  }

  if (layout.editor.secondaryPane !== null) {
    const targetPane: EditorPaneId = direction === 'left' ? 'primary' : 'secondary';
    if (fromPane === targetPane) {
      return layout;
    }
    return moveEditorTabToPane(layout, fromPane, fromIndex, targetPane, undefined, viewport);
  }

  const draggedTab = source.tabs[fromIndex]!;
  if (source.tabs.length === 1) {
    const duplicatedPane: EditorPaneState = { tabs: [draggedTab], activeTabIndex: 0 };
    return clampDockedWorkbenchLayout(
      {
        ...layout,
        editor: {
          ...layout.editor,
          primaryPane: duplicatedPane,
          secondaryPane: { ...duplicatedPane, tabs: [...duplicatedPane.tabs] },
          activePane: direction === 'left' ? 'primary' : 'secondary',
        },
      },
      viewport,
    );
  }

  const remainingPane = removeTabFromPane(source, fromIndex);
  const isolatedPane: EditorPaneState = { tabs: [draggedTab], activeTabIndex: 0 };
  return clampDockedWorkbenchLayout(
    {
      ...layout,
      editor: {
        ...layout.editor,
        primaryPane: direction === 'left' ? isolatedPane : remainingPane,
        secondaryPane: direction === 'left' ? remainingPane : isolatedPane,
        activePane: direction === 'left' ? 'primary' : 'secondary',
      },
    },
    viewport,
  );
}

export function collapseSecondaryEditorPane(
  layout: DockedWorkbenchLayout,
  viewport: ViewportSize,
): DockedWorkbenchLayout {
  if (!layout.editor.secondaryPane) {
    return layout;
  }
  let mergedPrimary = layout.editor.primaryPane;
  for (const tab of layout.editor.secondaryPane.tabs) {
    if (!mergedPrimary.tabs.some((existing) => isSameEditorTab(existing, tab))) {
      mergedPrimary = {
        ...mergedPrimary,
        tabs: [...mergedPrimary.tabs, tab],
      };
    }
  }
  return clampDockedWorkbenchLayout(
    {
      ...layout,
      editor: {
        ...layout.editor,
        primaryPane: mergedPrimary,
        secondaryPane: null,
        activePane: 'primary',
      },
    },
    viewport,
  );
}

function removeMatchingTabFromPane(pane: EditorPaneState, tab: EditorTabKind): EditorPaneState {
  const index = pane.tabs.findIndex((t) => isSameEditorTab(t, tab));
  return index === -1 ? pane : removeTabFromPane(pane, index);
}

/**
 * Splits the editor into primary and secondary panes with `primaryTab` active on
 * the left and `secondaryTab` active on the right, avoiding duplicate tabs across panes.
 */
export function openSideBySideEditorTabs(
  layout: DockedWorkbenchLayout,
  primaryTab: EditorTabKind,
  secondaryTab: EditorTabKind,
  viewport: ViewportSize,
  activePane: EditorPaneId = 'primary',
): DockedWorkbenchLayout {
  const primaryCleaned = removeMatchingTabFromPane(layout.editor.primaryPane, secondaryTab);
  const nextPrimary = upsertTabInPane(primaryCleaned, primaryTab);
  const baseSecondary = layout.editor.secondaryPane
    ? removeMatchingTabFromPane(layout.editor.secondaryPane, primaryTab)
    : { tabs: [], activeTabIndex: -1 };
  const nextSecondary = upsertTabInPane(baseSecondary, secondaryTab);

  return clampDockedWorkbenchLayout(
    {
      ...layout,
      editor: {
        ...layout.editor,
        primaryPane: nextPrimary,
        secondaryPane: nextSecondary,
        activePane,
      },
    },
    viewport,
  );
}

/**
 * Collapses the secondary pane into the primary pane and activates `activeTab`.
 */
export function mergeEditorPanesSelectingTab(
  layout: DockedWorkbenchLayout,
  activeTab: EditorTabKind,
  viewport: ViewportSize,
): DockedWorkbenchLayout {
  const collapsed = collapseSecondaryEditorPane(layout, viewport);
  return openEditorTab(collapsed, activeTab, viewport, 'primary');
}

/**
 * Resets the docked editor to a single primary pane containing only `tab`,
 * closing all other tabs and collapsing any secondary split pane.
 */
export function resetEditorToTab(
  layout: DockedWorkbenchLayout,
  tab: EditorTabKind,
  viewport: ViewportSize,
): DockedWorkbenchLayout {
  return clampDockedWorkbenchLayout(
    {
      ...layout,
      editor: {
        ...layout.editor,
        primaryPane: { tabs: [tab], activeTabIndex: 0 },
        secondaryPane: null,
        activePane: 'primary',
      },
    },
    viewport,
  );
}

export function setEditorSplitRatio(
  layout: DockedWorkbenchLayout,
  splitRatio: number,
  viewport: ViewportSize,
): DockedWorkbenchLayout {
  return clampDockedWorkbenchLayout(
    {
      ...layout,
      editor: {
        ...layout.editor,
        splitRatio,
      },
    },
    viewport,
  );
}

const VALID_MODES: readonly WorkbenchMode[] = ['lab', 'build_pipeline', 'tech_tree'];

export function isDockedWorkbenchLayout(raw: unknown): raw is DockedWorkbenchLayout {
  if (!raw || typeof raw !== 'object') {
    return false;
  }
  const candidate = raw as Partial<DockedWorkbenchLayout>;
  return (
    candidate.schemaVersion === 2 &&
    typeof candidate.leftSidebar === 'object' &&
    candidate.leftSidebar !== null &&
    typeof candidate.rightSidebar === 'object' &&
    candidate.rightSidebar !== null &&
    typeof candidate.bottomPanel === 'object' &&
    candidate.bottomPanel !== null &&
    typeof candidate.editor === 'object' &&
    candidate.editor !== null &&
    typeof candidate.editor.primaryPane === 'object' &&
    candidate.editor.primaryPane !== null &&
    Array.isArray(candidate.editor.primaryPane.tabs)
  );
}

/**
 * Migrates any saved layout (docked V2, legacy floating V1/V2, or corrupt/missing)
 * into a viewport-clamped DockedWorkbenchLayout.
 */
export function getActiveFilePathFromDockedLayout(
  layout: DockedWorkbenchLayout | null,
  fallbackPath = 'src/main.c',
): string {
  if (!layout) {
    return fallbackPath;
  }
  const activePane =
    layout.editor.activePane === 'secondary' && layout.editor.secondaryPane
      ? layout.editor.secondaryPane
      : layout.editor.primaryPane;
  const activeTab = activePane.tabs[activePane.activeTabIndex];
  if (activeTab?.kind === 'file') {
    return activeTab.path;
  }
  const firstFileTab = activePane.tabs.find(
    (tab): tab is Extract<EditorTabKind, { kind: 'file' }> => tab.kind === 'file',
  );
  return firstFileTab?.path ?? fallbackPath;
}

function mapPaneTabs(
  pane: EditorPaneState,
  mapper: (tab: EditorTabKind) => EditorTabKind | null,
): EditorPaneState {
  const nextTabs = pane.tabs
    .map(mapper)
    .filter((tab): tab is EditorTabKind => tab !== null);
  return normalizeEditorPane({
    tabs: nextTabs,
    activeTabIndex: pane.activeTabIndex,
  });
}

export function renameFilesInDockedLayout(
  layout: DockedWorkbenchLayout,
  renames: readonly { oldPath: string; newPath: string }[],
  viewport: ViewportSize,
): DockedWorkbenchLayout {
  const renameMap = new Map(renames.map((r) => [r.oldPath, r.newPath]));
  const mapTab = (tab: EditorTabKind): EditorTabKind => {
    if (tab.kind !== 'file') return tab;
    const nextPath = renameMap.get(tab.path);
    return nextPath ? { kind: 'file', path: nextPath } : tab;
  };

  return clampDockedWorkbenchLayout(
    {
      ...layout,
      editor: {
        ...layout.editor,
        primaryPane: mapPaneTabs(layout.editor.primaryPane, mapTab),
        secondaryPane: layout.editor.secondaryPane
          ? mapPaneTabs(layout.editor.secondaryPane, mapTab)
          : null,
      },
    },
    viewport,
  );
}

export function renameFileInDockedLayout(
  layout: DockedWorkbenchLayout,
  oldPath: string,
  newPath: string,
  viewport: ViewportSize,
): DockedWorkbenchLayout {
  return renameFilesInDockedLayout(layout, [{ oldPath, newPath }], viewport);
}

export function removeFilesFromDockedLayout(
  layout: DockedWorkbenchLayout,
  targetPaths: readonly string[],
  fallbackPath: string,
  viewport: ViewportSize,
): DockedWorkbenchLayout {
  const targetSet = new Set(targetPaths);
  const filterTab = (tab: EditorTabKind): EditorTabKind | null =>
    tab.kind === 'file' && targetSet.has(tab.path) ? null : tab;

  const nextPrimary = mapPaneTabs(layout.editor.primaryPane, filterTab);
  const nextSecondary = layout.editor.secondaryPane
    ? mapPaneTabs(layout.editor.secondaryPane, filterTab)
    : null;

  return clampDockedWorkbenchLayout(
    {
      ...layout,
      editor: {
        ...layout.editor,
        primaryPane:
          nextPrimary.tabs.length > 0
            ? nextPrimary
            : { tabs: [{ kind: 'file', path: fallbackPath }], activeTabIndex: 0 },
        secondaryPane: nextSecondary,
      },
    },
    viewport,
  );
}

export function removeFileFromDockedLayout(
  layout: DockedWorkbenchLayout,
  targetPath: string,
  fallbackPath: string,
  viewport: ViewportSize,
): DockedWorkbenchLayout {
  return removeFilesFromDockedLayout(layout, [targetPath], fallbackPath, viewport);
}

export function migrateLegacyLayoutToDocked(
  raw: unknown,
  viewport: ViewportSize,
): DockedWorkbenchLayout {
  if (isDockedWorkbenchLayout(raw)) {
    return clampDockedWorkbenchLayout(raw, viewport);
  }

  const defaults = createDefaultDockedWorkbenchLayout(viewport);
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  const legacy = raw as {
    activeMode?: unknown;
    activeStageId?: unknown;
    activeFilePath?: unknown;
  };

  const activeMode: WorkbenchMode = VALID_MODES.includes(legacy.activeMode as WorkbenchMode)
    ? (legacy.activeMode as WorkbenchMode)
    : defaults.activeMode;

  const activeStageId =
    typeof legacy.activeStageId === 'string' && legacy.activeStageId.length > 0
      ? legacy.activeStageId
      : defaults.activeStageId;

  const primaryTabs: EditorTabKind[] =
    typeof legacy.activeFilePath === 'string' && legacy.activeFilePath.length > 0
      ? [{ kind: 'file', path: legacy.activeFilePath }]
      : defaults.editor.primaryPane.tabs;

  return clampDockedWorkbenchLayout(
    {
      ...defaults,
      activeMode,
      activeStageId,
      editor: {
        ...defaults.editor,
        primaryPane: {
          tabs: primaryTabs,
          activeTabIndex: 0,
        },
      },
    },
    viewport,
  );
}

/**
 * Creates the initial docked layout for a fresh save, starting in tech_tree mode
 * with the briefing sidebar open.
 */
export function createInitialDockedLayout(viewport: ViewportSize): DockedWorkbenchLayout {
  const defaultLayout = createDefaultDockedWorkbenchLayout(viewport);
  return clampDockedWorkbenchLayout(
    {
      ...defaultLayout,
      activeMode: 'tech_tree',
      leftSidebar: {
        ...defaultLayout.leftSidebar,
        view: 'briefing',
        isOpen: true,
      },
    },
    viewport,
  );
}
