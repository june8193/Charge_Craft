export interface ViewportSize {
  width: number;
  height: number;
}

export interface FloatingWindowState {
  x: number;
  y: number;
  width: number;
  height: number;
  isOpen: boolean;
  isMinimized: boolean;
  isSnappedLeft: boolean;
  zIndex: number;
}

export type WorkbenchMode = 'lab' | 'tech_tree';

export interface WorkbenchLayout {
  windows: {
    mainEditor: FloatingWindowState;
    datasheet: FloatingWindowState;
  };
  peekActive: boolean;
  activeMode: WorkbenchMode;
  activeFilePath: string;
  activeStageId?: string;
  folderTreeExpanded: boolean;
}

function clampNumber(value: number, min: number, max: number): number {
  if (max < min) {
    return min;
  }
  return Math.min(Math.max(value, min), max);
}

export function clampWindowToViewport(
  win: FloatingWindowState,
  viewport: ViewportSize,
): FloatingWindowState {
  const safeViewportW = Math.max(1, Math.floor(viewport.width));
  const safeViewportH = Math.max(1, Math.floor(viewport.height));

  const minWidth = Math.min(320, safeViewportW);
  const minHeight = Math.min(220, safeViewportH);

  const width = clampNumber(Math.round(win.width), minWidth, safeViewportW);
  const height = clampNumber(Math.round(win.height), minHeight, safeViewportH);
  const x = clampNumber(Math.round(win.x), 0, safeViewportW - width);
  const y = clampNumber(Math.round(win.y), 0, safeViewportH - height);

  return {
    ...win,
    x,
    y,
    width,
    height,
  };
}

export function clampWorkbenchLayout(
  layout: WorkbenchLayout,
  viewport: ViewportSize,
): WorkbenchLayout {
  const defaults = createDefaultDatasheetWindow(viewport);
  return {
    ...layout,
    activeStageId: layout.activeStageId ?? '1-1',
    windows: {
      mainEditor: clampWindowToViewport(layout.windows.mainEditor, viewport),
      datasheet: clampWindowToViewport(layout.windows.datasheet ?? defaults, viewport),
    },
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
    zIndex: 15,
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
        zIndex: 10,
      },
      datasheet: createDefaultDatasheetWindow(viewport),
    },
    peekActive: false,
    activeMode: 'lab',
    activeFilePath: 'src/main.c',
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
  return {
    mainEditor: { ...windows.mainEditor, zIndex: target === 'mainEditor' ? 25 : 15 },
    datasheet: { ...windows.datasheet, zIndex: target === 'datasheet' ? 25 : 15 },
  };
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
          x: nextSnapped ? 0 : 24,
          y: nextSnapped ? 52 : 64,
          height: nextSnapped ? Math.max(320, viewport.height - 108) : 560,
        },
      },
    },
    viewport,
  );
}
