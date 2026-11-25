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

export interface FloatingWindowState extends WindowBounds {
  isOpen: boolean;
  isMinimized: boolean;
  isSnappedLeft: boolean;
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
  peekActive: boolean;
  activeMode: WorkbenchMode;
  activeFilePath: string;
  secondaryFilePath?: string | null;
  activeStageId?: string;
  folderTreeExpanded: boolean;
}

const MIN_WINDOW_WIDTH = 320;
const MIN_WINDOW_HEIGHT = 220;
const MAXIMIZED_TOP_INSET = 44;
const MAXIMIZED_BOTTOM_RESERVE = 52; // 44px top HUD + 52px bottom launcher = 96px total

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

export function clampWindowToViewport(
  win: FloatingWindowState,
  viewport: ViewportSize,
): FloatingWindowState {
  const { safeViewportW, safeViewportH, minWidth, minHeight } = getViewportConstraints(viewport);
  const isMaximized = Boolean(win.isMaximized);
  const source = isMaximized ? getMaximizedBounds(viewport) : win;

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
  };
}

export function clampWorkbenchLayout(
  layout: WorkbenchLayout,
  viewport: ViewportSize,
): WorkbenchLayout {
  const defaultSecondary = createDefaultSecondaryEditorWindow(viewport);
  const defaultDatasheet = createDefaultDatasheetWindow(viewport);
  const defaultOscilloscope = createDefaultOscilloscopeWindow(viewport);
  const defaultTestbed = createDefaultTestbedWindow(viewport);
  const defaultBriefing = createDefaultBriefingWindow(viewport);
  return {
    ...layout,
    activeStageId: layout.activeStageId ?? '1-1',
    secondaryFilePath: layout.secondaryFilePath ?? null,
    windows: {
      mainEditor: clampWindowToViewport(layout.windows.mainEditor, viewport),
      secondaryEditor: clampWindowToViewport(
        layout.windows.secondaryEditor ?? defaultSecondary,
        viewport,
      ),
      datasheet: clampWindowToViewport(layout.windows.datasheet ?? defaultDatasheet, viewport),
      oscilloscope: clampWindowToViewport(
        layout.windows.oscilloscope ?? defaultOscilloscope,
        viewport,
      ),
      testbed: clampWindowToViewport(layout.windows.testbed ?? defaultTestbed, viewport),
      briefing: clampWindowToViewport(layout.windows.briefing ?? defaultBriefing, viewport),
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
    peekActive: false,
    activeMode: 'lab',
    activeFilePath: 'src/main.c',
    secondaryFilePath: null,
    activeStageId: '1-1',
    folderTreeExpanded: true,
  };

  return clampWorkbenchLayout(defaultLayout, viewport);
}

export type WorkbenchWindowId = keyof WorkbenchLayout['windows'];

export function withFocusedWindow(
  windows: WorkbenchLayout['windows'],
  target: WorkbenchWindowId,
): WorkbenchLayout['windows'] {
  const others = (
    [
      'mainEditor',
      'secondaryEditor',
      'datasheet',
      'oscilloscope',
      'testbed',
      'briefing',
    ] as WorkbenchWindowId[]
  )
    .filter((id) => id !== target)
    .sort((a, b) => windows[a].zIndex - windows[b].zIndex);

  const next = { ...windows };
  others.forEach((id, index) => {
    next[id] = { ...windows[id], zIndex: 12 + index * 2 };
  });
  next[target] = { ...windows[target], zIndex: 25 };
  return next;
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
        isMaximized: false,
        restoreBounds: undefined,
      }
    : {
        ...win,
        ...getMaximizedBounds(viewport),
        isSnappedLeft: false,
        isSnappedBottom: false,
        isMaximized: true,
        restoreBounds: pickWindowBounds(win),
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
