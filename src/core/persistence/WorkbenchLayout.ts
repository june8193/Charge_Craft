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
  isSnappedBottom?: boolean;
  zIndex: number;
}

export type WorkbenchMode = 'lab' | 'build_pipeline' | 'tech_tree';

export interface WorkbenchLayout {
  windows: {
    mainEditor: FloatingWindowState;
    secondaryEditor: FloatingWindowState;
    datasheet: FloatingWindowState;
    oscilloscope: FloatingWindowState;
  };
  peekActive: boolean;
  activeMode: WorkbenchMode;
  activeFilePath: string;
  secondaryFilePath?: string | null;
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
  const defaultSecondary = createDefaultSecondaryEditorWindow(viewport);
  const defaultDatasheet = createDefaultDatasheetWindow(viewport);
  const defaultOscilloscope = createDefaultOscilloscopeWindow(viewport);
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
    zIndex: 15,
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
        zIndex: 10,
      },
      secondaryEditor: createDefaultSecondaryEditorWindow(viewport),
      datasheet: createDefaultDatasheetWindow(viewport),
      oscilloscope: createDefaultOscilloscopeWindow(viewport),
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
  return {
    mainEditor: { ...windows.mainEditor, zIndex: target === 'mainEditor' ? 25 : 15 },
    secondaryEditor: {
      ...windows.secondaryEditor,
      zIndex: target === 'secondaryEditor' ? 25 : 15,
    },
    datasheet: { ...windows.datasheet, zIndex: target === 'datasheet' ? 25 : 15 },
    oscilloscope: { ...windows.oscilloscope, zIndex: target === 'oscilloscope' ? 25 : 15 },
  };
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
          x: nextSnapped ? 0 : 24,
          y: nextSnapped ? 52 : 64,
          height: nextSnapped ? Math.max(320, viewport.height - 108) : 560,
        },
      },
    },
    viewport,
  );
}
