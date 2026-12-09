export {
  BOTTOM_PANEL_DEFAULT_HEIGHT,
  LEFT_SIDEBAR_DEFAULT_WIDTH,
  RIGHT_SIDEBAR_DEFAULT_WIDTH,
  clampBottomPanelHeight,
  clampBottomSplitRatio,
  clampDockedWorkbenchLayout,
  clampEditorSplitRatio,
  clampLeftSidebarWidth,
  clampRightSidebarWidth,
  closeEditorTab,
  collapseSecondaryEditorPane,
  createDefaultDockedWorkbenchLayout,
  getActiveFilePathFromDockedLayout,
  isDockedWorkbenchLayout,
  isSameEditorTab,
  mergeEditorPanesSelectingTab,
  migrateLegacyLayoutToDocked,
  moveEditorTabToPane,
  openEditorTab,
  openLeftSidebarView,
  openSideBySideEditorTabs,
  removeFileFromDockedLayout,
  removeFilesFromDockedLayout,
  renameFileInDockedLayout,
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
  type BottomPanelTab,
  type BottomPanelUnlockOptions,
  type DockedWorkbenchLayout,
  type EditorDocTab,
  type EditorPaneId,
  type EditorPaneState,
  type EditorSplitDirection,
  type EditorTabKind,
  type LeftSidebarView,
} from './DockedWorkbenchLayout';

export interface ViewportSize {
  width: number;
  height: number;
}

export interface WindowBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type ResizeDirection = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

export type SnapEdge = 'left' | 'right' | null;
export type SnapTarget = 'left' | 'right' | 'maximized' | null;

export interface FloatingWindowState extends WindowBounds {
  isOpen: boolean;
  isMinimized: boolean;
  isSnappedLeft: boolean;
  snapEdge?: SnapEdge;
  isSnappedBottom?: boolean;
  isMaximized?: boolean;
  restoreBounds?: WindowBounds;
  zIndex: number;
}

export type WorkbenchMode = 'lab' | 'build_pipeline' | 'tech_tree';

export interface WorkbenchLayout {
  windows: {
    mainEditor: FloatingWindowState;
    secondaryEditor: FloatingWindowState;
    datasheet: FloatingWindowState;
    oscilloscope: FloatingWindowState;
    testbed: FloatingWindowState;
    briefing: FloatingWindowState;
  };
  activeMode: WorkbenchMode;
  activeFilePath: string;
  secondaryFilePath?: string | null;
  activeStageId?: string;
  folderTreeExpanded: boolean;
  splitRatio?: number;
}

const MIN_WINDOW_WIDTH = 320;
const MIN_WINDOW_HEIGHT = 220;
const MAXIMIZED_TOP_INSET = 44;
const MAXIMIZED_BOTTOM_RESERVE = 52; // 44px top HUD + 52px bottom launcher = 96px total
const EDGE_SNAP_THRESHOLD = 24;
const TOP_SNAP_THRESHOLD = 24;
const DEFAULT_SPLIT_RATIO = 0.5;
const MIN_SPLIT_RATIO = 0.3;
const MAX_SPLIT_RATIO = 0.7;
const SPLIT_DIVIDER_WIDTH = 8;

function clampNumber(value: number, min: number, max: number): number {
  if (max < min) {
    return min;
  }
  return Math.min(Math.max(value, min), max);
}

function normalizeViewport(viewport: ViewportSize): ViewportSize {
  return {
    width: Math.max(1, Math.floor(viewport.width)),
    height: Math.max(1, Math.floor(viewport.height)),
  };
}

function getViewportConstraints(viewport: ViewportSize) {
  const { width: safeViewportW, height: safeViewportH } = normalizeViewport(viewport);
  return {
    safeViewportW,
    safeViewportH,
    minWidth: Math.min(MIN_WINDOW_WIDTH, safeViewportW),
    minHeight: Math.min(MIN_WINDOW_HEIGHT, safeViewportH),
  };
}

function pickWindowBounds(bounds: WindowBounds): WindowBounds {
  return { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height };
}

export function getMaximizedBounds(viewport: ViewportSize): WindowBounds {
  const { safeViewportW, safeViewportH } = getViewportConstraints(viewport);
  const top = Math.min(MAXIMIZED_TOP_INSET, Math.max(0, safeViewportH - MIN_WINDOW_HEIGHT));
  const maxHeight = Math.max(
    Math.min(MIN_WINDOW_HEIGHT, safeViewportH),
    safeViewportH - (MAXIMIZED_TOP_INSET + MAXIMIZED_BOTTOM_RESERVE),
  );
  return {
    x: 0,
    y: top,
    width: safeViewportW,
    height: Math.min(maxHeight, safeViewportH - top),
  };
}

export function getWindowSnapEdge(
  win: Pick<FloatingWindowState, 'isMaximized' | 'snapEdge' | 'isSnappedLeft'>,
): SnapEdge {
  if (win.isMaximized) {
    return null;
  }
  return win.snapEdge ?? (win.isSnappedLeft ? 'left' : null);
}

export function isWindowSnappedOrMaximized(
  win: Pick<FloatingWindowState, 'isMaximized' | 'snapEdge' | 'isSnappedLeft'>,
): boolean {
  return Boolean(win.isMaximized || getWindowSnapEdge(win));
}

export function detectSnapTarget(
  pointerX: number,
  pointerY: number,
  viewport: ViewportSize,
): SnapTarget {
  const { width: safeViewportW } = normalizeViewport(viewport);
  if (pointerX <= EDGE_SNAP_THRESHOLD) {
    return 'left';
  }
  if (pointerX >= safeViewportW - EDGE_SNAP_THRESHOLD) {
    return 'right';
  }
  if (pointerY <= MAXIMIZED_TOP_INSET + TOP_SNAP_THRESHOLD) {
    return 'maximized';
  }
  return null;
}

export function clampSplitRatio(ratio?: number): number {
  if (typeof ratio !== 'number' || !Number.isFinite(ratio)) {
    return DEFAULT_SPLIT_RATIO;
  }
  return clampNumber(ratio, MIN_SPLIT_RATIO, MAX_SPLIT_RATIO);
}

function getSplitLeftWidth(workAreaWidth: number, splitRatio = DEFAULT_SPLIT_RATIO): number {
  const rawLeftWidth = Math.round(workAreaWidth * clampSplitRatio(splitRatio));
  const minWidth = Math.min(MIN_WINDOW_WIDTH, workAreaWidth);
  if (workAreaWidth >= minWidth * 2) {
    return clampNumber(rawLeftWidth, minWidth, workAreaWidth - minWidth);
  }
  return rawLeftWidth;
}

export function getSnapTargetBounds(
  target: Exclude<SnapTarget, null>,
  viewport: ViewportSize,
  splitRatio = DEFAULT_SPLIT_RATIO,
): WindowBounds {
  const workArea = getMaximizedBounds(viewport);
  if (target === 'maximized') {
    return workArea;
  }
  const leftWidth = getSplitLeftWidth(workArea.width, splitRatio);
  if (target === 'left') {
    return {
      x: 0,
      y: workArea.y,
      width: leftWidth,
      height: workArea.height,
    };
  }
  return {
    x: leftWidth,
    y: workArea.y,
    width: workArea.width - leftWidth,
    height: workArea.height,
  };
}

export function hasActiveSplitPair(layout: WorkbenchLayout): boolean {
  let hasLeft = false;
  let hasRight = false;
  for (const win of Object.values(layout.windows)) {
    if (!win.isOpen || win.isMinimized) {
      continue;
    }
    const edge = getWindowSnapEdge(win);
    if (edge === 'left') {
      hasLeft = true;
    } else if (edge === 'right') {
      hasRight = true;
    }
    if (hasLeft && hasRight) {
      return true;
    }
  }
  return false;
}

export function getSplitDividerBounds(
  layout: WorkbenchLayout,
  viewport: ViewportSize,
): WindowBounds | null {
  if (!hasActiveSplitPair(layout)) {
    return null;
  }
  const workArea = getMaximizedBounds(viewport);
  const leftWidth = getSplitLeftWidth(workArea.width, layout.splitRatio);
  return {
    x: leftWidth,
    y: workArea.y,
    width: SPLIT_DIVIDER_WIDTH,
    height: workArea.height,
  };
}

export function updateSplitRatio(
  layout: WorkbenchLayout,
  nextRatio: number,
  viewport: ViewportSize,
): WorkbenchLayout {
  return clampWorkbenchLayout(
    {
      ...layout,
      splitRatio: clampSplitRatio(nextRatio),
    },
    viewport,
  );
}

export function applyWindowSnap(
  layout: WorkbenchLayout,
  target: WorkbenchWindowId,
  snapTarget: Exclude<SnapTarget, null>,
  viewport: ViewportSize,
): WorkbenchLayout {
  const win = layout.windows[target];
  const restoreBounds = isWindowSnappedOrMaximized(win)
    ? (win.restoreBounds ?? pickWindowBounds(win))
    : pickWindowBounds(win);
  const nextBounds = getSnapTargetBounds(snapTarget, viewport, layout.splitRatio);
  const nextSnapEdge: SnapEdge = snapTarget === 'maximized' ? null : snapTarget;

  return clampWorkbenchLayout(
    {
      ...layout,
      windows: {
        ...layout.windows,
        [target]: {
          ...win,
          ...nextBounds,
          snapEdge: nextSnapEdge,
          isSnappedLeft: nextSnapEdge === 'left',
          isSnappedBottom: false,
          isMaximized: snapTarget === 'maximized',
          restoreBounds,
        },
      },
    },
    viewport,
  );
}

export function unsnapWindowForDrag(
  win: FloatingWindowState,
  pointerX: number,
  pointerY: number,
  grabRatioX: number,
  grabOffsetY: number,
  viewport: ViewportSize,
): FloatingWindowState {
  const restored = win.restoreBounds ?? pickWindowBounds(win);
  const { safeViewportW, safeViewportH, minWidth, minHeight } = getViewportConstraints(viewport);
  const width = clampNumber(Math.round(restored.width), minWidth, safeViewportW);
  const height = clampNumber(Math.round(restored.height), minHeight, safeViewportH);
  const clampedRatioX = clampNumber(grabRatioX, 0.1, 0.9);
  const clampedOffsetY = clampNumber(grabOffsetY, 0, 34);
  const x = clampNumber(Math.round(pointerX - width * clampedRatioX), 0, safeViewportW - width);
  const y = clampNumber(Math.round(pointerY - clampedOffsetY), 0, safeViewportH - height);

  return {
    ...win,
    x,
    y,
    width,
    height,
    isMaximized: false,
    snapEdge: null,
    isSnappedLeft: false,
    isSnappedBottom: false,
    restoreBounds: undefined,
  };
}

export function clampWindowToViewport(
  win: FloatingWindowState,
  viewport: ViewportSize,
  splitRatio = DEFAULT_SPLIT_RATIO,
): FloatingWindowState {
  const { safeViewportW, safeViewportH, minWidth, minHeight } = getViewportConstraints(viewport);
  const isMaximized = Boolean(win.isMaximized);
  const snapEdge = getWindowSnapEdge(win);
  const source = isMaximized
    ? getMaximizedBounds(viewport)
    : snapEdge
      ? getSnapTargetBounds(snapEdge, viewport, splitRatio)
      : win;

  const width = clampNumber(Math.round(source.width), minWidth, safeViewportW);
  const height = clampNumber(Math.round(source.height), minHeight, safeViewportH);
  const x = clampNumber(Math.round(source.x), 0, safeViewportW - width);
  const y = clampNumber(Math.round(source.y), 0, safeViewportH - height);

  return {
    ...win,
    x,
    y,
    width,
    height,
    isMaximized,
    snapEdge,
    isSnappedLeft: snapEdge === 'left',
  };
}

export function clampWorkbenchLayout(
  layout: WorkbenchLayout,
  viewport: ViewportSize,
): WorkbenchLayout {
  const splitRatio = clampSplitRatio(layout.splitRatio);
  const defaultSecondary = createDefaultSecondaryEditorWindow(viewport);
  const defaultDatasheet = createDefaultDatasheetWindow(viewport);
  const defaultOscilloscope = createDefaultOscilloscopeWindow(viewport);
  const defaultTestbed = createDefaultTestbedWindow(viewport);
  const defaultBriefing = createDefaultBriefingWindow(viewport);
  return {
    ...layout,
    splitRatio,
    activeStageId: layout.activeStageId ?? '1-1',
    secondaryFilePath: layout.secondaryFilePath ?? null,
    windows: {
      mainEditor: clampWindowToViewport(layout.windows.mainEditor, viewport, splitRatio),
      secondaryEditor: clampWindowToViewport(
        layout.windows.secondaryEditor ?? defaultSecondary,
        viewport,
        splitRatio,
      ),
      datasheet: clampWindowToViewport(
        layout.windows.datasheet ?? defaultDatasheet,
        viewport,
        splitRatio,
      ),
      oscilloscope: clampWindowToViewport(
        layout.windows.oscilloscope ?? defaultOscilloscope,
        viewport,
        splitRatio,
      ),
      testbed: clampWindowToViewport(layout.windows.testbed ?? defaultTestbed, viewport, splitRatio),
      briefing: clampWindowToViewport(
        layout.windows.briefing ?? defaultBriefing,
        viewport,
        splitRatio,
      ),
    },
  };
}

function createDefaultSecondaryEditorWindow(viewport: ViewportSize): FloatingWindowState {
  const width = Math.min(600, Math.max(340, Math.round(viewport.width * 0.42)));
  const height = Math.min(540, Math.max(300, Math.round(viewport.height * 0.64)));
  return {
    x: Math.max(24, viewport.width - width - 32),
    y: 84,
    width,
    height,
    isOpen: false,
    isMinimized: false,
    isSnappedLeft: false,
    isSnappedBottom: false,
    zIndex: 14,
  };
}

function createDefaultDatasheetWindow(viewport: ViewportSize): FloatingWindowState {
  const width = Math.min(620, Math.max(360, Math.round(viewport.width * 0.44)));
  const height = Math.min(580, Math.max(320, Math.round(viewport.height * 0.7)));
  return {
    x: Math.max(24, viewport.width - width - 24),
    y: 64,
    width,
    height,
    isOpen: false,
    isMinimized: false,
    isSnappedLeft: false,
    isSnappedBottom: false,
    isMaximized: false,
    zIndex: 15,
  };
}

function createDefaultTestbedWindow(viewport: ViewportSize): FloatingWindowState {
  const width = Math.min(440, Math.max(340, Math.round(viewport.width * 0.32)));
  const height = Math.min(440, Math.max(340, Math.round(viewport.height * 0.52)));
  return {
    x: Math.max(24, viewport.width - width - 24),
    y: Math.max(64, Math.round((viewport.height - height) * 0.5)),
    width,
    height,
    isOpen: true,
    isMinimized: false,
    isSnappedLeft: false,
    isSnappedBottom: false,
    isMaximized: false,
    zIndex: 12,
  };
}

function createDefaultBriefingWindow(viewport: ViewportSize): FloatingWindowState {
  const width = Math.min(440, Math.max(360, Math.round(viewport.width * 0.32)));
  const height = Math.min(540, Math.max(360, Math.round(viewport.height * 0.64)));
  return {
    x: Math.max(24, viewport.width - width - 16),
    y: 56,
    width,
    height,
    isOpen: true,
    isMinimized: false,
    isSnappedLeft: false,
    isSnappedBottom: false,
    isMaximized: false,
    zIndex: 16,
  };
}

function createDefaultOscilloscopeWindow(viewport: ViewportSize): FloatingWindowState {
  const width = Math.min(760, Math.max(400, Math.round(viewport.width * 0.56)));
  const height = 260;
  return {
    x: Math.max(16, Math.round((viewport.width - width) / 2)),
    y: Math.max(52, viewport.height - height - 56),
    width,
    height,
    isOpen: false,
    isMinimized: false,
    isSnappedLeft: false,
    isSnappedBottom: false,
    isMaximized: false,
    zIndex: 18,
  };
}

export function createDefaultWorkbenchLayout(viewport: ViewportSize): WorkbenchLayout {
  const width = Math.min(720, Math.max(360, Math.round(viewport.width * 0.52)));
  const height = Math.min(620, Math.max(320, Math.round(viewport.height * 0.72)));
  const defaultLayout: WorkbenchLayout = {
    windows: {
      mainEditor: {
        x: 24,
        y: 64,
        width,
        height,
        isOpen: true,
        isMinimized: false,
        isSnappedLeft: false,
        isSnappedBottom: false,
        isMaximized: false,
        zIndex: 20,
      },
      secondaryEditor: createDefaultSecondaryEditorWindow(viewport),
      datasheet: createDefaultDatasheetWindow(viewport),
      oscilloscope: createDefaultOscilloscopeWindow(viewport),
      testbed: createDefaultTestbedWindow(viewport),
      briefing: createDefaultBriefingWindow(viewport),
    },
    activeMode: 'lab',
    activeFilePath: 'src/main.c',
    secondaryFilePath: null,
    activeStageId: '1-1',
    folderTreeExpanded: true,
  };

  return clampWorkbenchLayout(defaultLayout, viewport);
}

export type WorkbenchWindowId = keyof WorkbenchLayout['windows'];

const ALL_WORKBENCH_WINDOW_IDS: readonly WorkbenchWindowId[] = [
  'mainEditor',
  'secondaryEditor',
  'datasheet',
  'oscilloscope',
  'testbed',
  'briefing',
];

export function withFocusedWindow(
  windows: WorkbenchLayout['windows'],
  target: WorkbenchWindowId,
): WorkbenchLayout['windows'] {
  const others = ALL_WORKBENCH_WINDOW_IDS
    .filter((id) => id !== target)
    .sort((a, b) => windows[a].zIndex - windows[b].zIndex);

  const next = { ...windows };
  others.forEach((id, index) => {
    next[id] = { ...windows[id], zIndex: 12 + index * 2 };
  });
  next[target] = { ...windows[target], zIndex: 25 };
  return next;
}

/**
 * Applies focus-first launcher switching for a floating window:
 * - Closed or minimized: opens/restores and raises to the top zIndex.
 * - Open and visible but buried behind another visible window: raises to the top zIndex.
 * - Open and already top-most among visible windows: minimizes the window.
 */
export function toggleLauncherWindowFocusFirst(
  windows: WorkbenchLayout['windows'],
  target: WorkbenchWindowId,
): WorkbenchLayout['windows'] {
  const win = windows[target];
  const isVisible = win.isOpen && !win.isMinimized;

  if (!isVisible) {
    const focused = withFocusedWindow(windows, target);
    return {
      ...focused,
      [target]: {
        ...focused[target],
        isOpen: true,
        isMinimized: false,
      },
    };
  }

  const isTopMostVisible = ALL_WORKBENCH_WINDOW_IDS.every(
    (id) =>
      id === target ||
      !windows[id].isOpen ||
      windows[id].isMinimized ||
      win.zIndex > windows[id].zIndex,
  );

  if (isTopMostVisible) {
    return {
      ...windows,
      [target]: {
        ...win,
        isMinimized: true,
      },
    };
  }

  return withFocusedWindow(windows, target);
}

export function toggleOscilloscopeSnapBottom(
  layout: WorkbenchLayout,
  viewport: ViewportSize,
): WorkbenchLayout {
  const win = layout.windows.oscilloscope;
  const nextSnapped = !win.isSnappedBottom;
  const snappedWidth = Math.min(840, Math.max(400, Math.round(viewport.width * 0.64)));
  const snappedHeight = 250;
  return clampWorkbenchLayout(
    {
      ...layout,
      windows: {
        ...layout.windows,
        oscilloscope: {
          ...win,
          isSnappedBottom: nextSnapped,
          width: nextSnapped ? snappedWidth : win.width,
          height: nextSnapped ? snappedHeight : win.height,
          x: nextSnapped ? Math.round((viewport.width - snappedWidth) / 2) : 48,
          y: nextSnapped ? viewport.height - snappedHeight - 56 : Math.max(64, viewport.height - 360),
        },
      },
    },
    viewport,
  );
}

export function toggleMainEditorSnapLeft(
  layout: WorkbenchLayout,
  viewport: ViewportSize,
): WorkbenchLayout {
  const win = layout.windows.mainEditor;
  const nextSnapped = !win.isSnappedLeft;
  return clampWorkbenchLayout(
    {
      ...layout,
      windows: {
        ...layout.windows,
        mainEditor: {
          ...win,
          isSnappedLeft: nextSnapped,
          isMaximized: false,
          restoreBounds: undefined,
          x: nextSnapped ? 0 : 24,
          y: nextSnapped ? 52 : 64,
          height: nextSnapped ? Math.max(320, viewport.height - 108) : 560,
        },
      },
    },
    viewport,
  );
}

export function toggleWindowMaximize(
  layout: WorkbenchLayout,
  target: WorkbenchWindowId,
  viewport: ViewportSize,
): WorkbenchLayout {
  const win = layout.windows[target];
  const nextWindow: FloatingWindowState = win.isMaximized
    ? {
        ...win,
        ...(win.restoreBounds ?? pickWindowBounds(win)),
        snapEdge: null,
        isSnappedLeft: false,
        isMaximized: false,
        restoreBounds: undefined,
      }
    : {
        ...win,
        ...getMaximizedBounds(viewport),
        snapEdge: null,
        isSnappedLeft: false,
        isSnappedBottom: false,
        isMaximized: true,
        restoreBounds:
          (win.snapEdge || win.isSnappedLeft) && win.restoreBounds
            ? win.restoreBounds
            : pickWindowBounds(win),
      };

  return clampWorkbenchLayout(
    {
      ...layout,
      windows: {
        ...layout.windows,
        [target]: nextWindow,
      },
    },
    viewport,
  );
}

export function computeResizedBounds(
  origin: WindowBounds,
  dir: ResizeDirection,
  dx: number,
  dy: number,
  viewport: ViewportSize,
): WindowBounds {
  const { safeViewportW, safeViewportH, minWidth, minHeight } = getViewportConstraints(viewport);

  let left = origin.x;
  let top = origin.y;
  let right = origin.x + origin.width;
  let bottom = origin.y + origin.height;

  if (dir.includes('w')) {
    left = clampNumber(Math.round(origin.x + dx), 0, right - minWidth);
  }
  if (dir.includes('e')) {
    right = clampNumber(Math.round(origin.x + origin.width + dx), left + minWidth, safeViewportW);
  }
  if (dir.includes('n')) {
    top = clampNumber(Math.round(origin.y + dy), 0, bottom - minHeight);
  }
  if (dir.includes('s')) {
    bottom = clampNumber(Math.round(origin.y + origin.height + dy), top + minHeight, safeViewportH);
  }

  return {
    x: left,
    y: top,
    width: right - left,
    height: bottom - top,
  };
}
