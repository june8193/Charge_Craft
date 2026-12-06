export const APP_DISPLAY_NAME = 'Charge Craft';
export const TITLEBAR_HEIGHT = 32;
export const ZOOM_LEVEL_STEP = 0.5;
export const MIN_ZOOM_LEVEL = -3;
export const MAX_ZOOM_LEVEL = 3;

export interface WindowChromeOptions {
  titleBarStyle: 'hidden';
  titleBarOverlay?: {
    color: string;
    symbolColor: string;
    height: number;
  };
  trafficLightPosition?: {
    x: number;
    y: number;
  };
}

export interface WindowShortcutInput {
  type: string;
  key: string;
  code: string;
  control: boolean;
  meta: boolean;
  shift: boolean;
  alt: boolean;
}

export type WindowShortcutAction =
  | 'block'
  | 'toggle-fullscreen'
  | 'zoom-in'
  | 'zoom-out'
  | 'zoom-reset'
  | 'pass';

export interface MenuApiLike<TMenu = unknown> {
  setApplicationMenu(menu: TMenu | null): void;
  buildFromTemplate(template: Array<{ role: 'appMenu' | 'editMenu' }>): TMenu;
}

export interface WindowLike {
  on(event: 'page-title-updated', listener: (event: { preventDefault(): void }) => void): unknown;
  removeMenu(): void;
  isFullScreen(): boolean;
  setFullScreen(flag: boolean): void;
  webContents: {
    on(
      event: 'before-input-event',
      listener: (event: { preventDefault(): void }, input: WindowShortcutInput) => void,
    ): unknown;
    getZoomLevel(): number;
    setZoomLevel(level: number): void;
  };
}

/**
 * Classifies keyboard input for Electron's `before-input-event` so DevTools
 * and reload shortcuts are blocked while fullscreen and zoom remain active.
 */
export function classifyWindowShortcut(
  input: WindowShortcutInput,
  platform: NodeJS.Platform = process.platform,
): WindowShortcutAction {
  if (input.type !== 'keyDown') {
    return 'pass';
  }

  const primaryMod = platform === 'darwin' ? input.meta : input.control;
  const secondaryMod = platform === 'darwin' ? input.control : input.meta;
  const keyLower = input.key.toLowerCase();

  // Block DevTools (F12, Ctrl/Cmd+Shift+I, Cmd+Option+I) and Reload (F5, Ctrl/Cmd+R, Ctrl/Cmd+Shift+R).
  if (input.key === 'F12' || input.code === 'F12') {
    return 'block';
  }
  if (input.key === 'F5' || input.code === 'F5') {
    return 'block';
  }
  if (primaryMod && !secondaryMod && input.shift && !input.alt && (keyLower === 'i' || input.code === 'KeyI')) {
    return 'block';
  }
  if (platform === 'darwin' && input.meta && !input.control && input.alt && (keyLower === 'i' || input.code === 'KeyI')) {
    return 'block';
  }
  if (primaryMod && !secondaryMod && !input.alt && (keyLower === 'r' || input.code === 'KeyR')) {
    return 'block';
  }

  // Fullscreen toggle (F11 without modifiers).
  if (
    (input.key === 'F11' || input.code === 'F11') &&
    !input.control &&
    !input.meta &&
    !input.shift &&
    !input.alt
  ) {
    return 'toggle-fullscreen';
  }

  // Zoom controls (Ctrl/Cmd + =/+/−/0).
  if (primaryMod && !secondaryMod && !input.alt) {
    if (
      input.key === '=' ||
      input.key === '+' ||
      input.code === 'Equal' ||
      input.code === 'NumpadAdd'
    ) {
      return 'zoom-in';
    }
    if (input.key === '-' || input.code === 'Minus' || input.code === 'NumpadSubtract') {
      return 'zoom-out';
    }
    if (input.key === '0' || input.code === 'Digit0' || input.code === 'Numpad0') {
      return 'zoom-reset';
    }
  }

  return 'pass';
}

/** Computes the next clamped Electron zoom level for a zoom action. */
export function computeNextZoomLevel(
  current: number,
  action: 'zoom-in' | 'zoom-out' | 'zoom-reset',
): number {
  if (action === 'zoom-reset') {
    return 0;
  }
  const delta = action === 'zoom-in' ? ZOOM_LEVEL_STEP : -ZOOM_LEVEL_STEP;
  return Math.min(MAX_ZOOM_LEVEL, Math.max(MIN_ZOOM_LEVEL, current + delta));
}

/**
 * Removes the application menu on Windows/Linux (`null`), and keeps a minimal
 * Edit-only menu on macOS so standard clipboard shortcuts continue working.
 */
export function applyApplicationMenuPolicy<TMenu>(
  menuApi: MenuApiLike<TMenu>,
  platform: NodeJS.Platform = process.platform,
): void {
  if (platform === 'darwin') {
    menuApi.setApplicationMenu(
      menuApi.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }]),
    );
    return;
  }
  menuApi.setApplicationMenu(null);
}

/** Attaches `before-input-event` handlers for blocked, fullscreen, and zoom shortcuts. */
export function attachWindowShortcuts(
  win: Pick<WindowLike, 'isFullScreen' | 'setFullScreen' | 'webContents'>,
  platform: NodeJS.Platform = process.platform,
): void {
  win.webContents.on('before-input-event', (event, input) => {
    const action = classifyWindowShortcut(input, platform);
    if (action === 'pass') {
      return;
    }

    event.preventDefault();

    if (action === 'toggle-fullscreen') {
      win.setFullScreen(!win.isFullScreen());
      return;
    }

    if (action === 'zoom-in' || action === 'zoom-out' || action === 'zoom-reset') {
      const nextZoom = computeNextZoomLevel(win.webContents.getZoomLevel(), action);
      win.webContents.setZoomLevel(nextZoom);
    }
  });
}

/** Formats the OS window and document title with an optional app version. */
export function formatWindowTitle(version?: string): string {
  const normalized = (version ?? '').trim().replace(/^v/i, '');
  return normalized ? `${APP_DISPLAY_NAME} v${normalized}` : APP_DISPLAY_NAME;
}

/** Configures window chrome by removing the menu bar (non-macOS), locking title, and attaching shortcuts. */
export function configureWindowChrome(
  win: WindowLike,
  platform: NodeJS.Platform = process.platform,
): void {
  if (platform !== 'darwin') {
    win.removeMenu();
  }
  win.on('page-title-updated', (event) => {
    event.preventDefault();
  });
  attachWindowShortcuts(win, platform);
}

/** Builds BrowserWindow chrome options for custom 32px hidden titlebar across platforms. */
export function buildWindowChromeOptions(
  platform: NodeJS.Platform = process.platform,
): WindowChromeOptions {
  if (platform === 'win32') {
    return {
      titleBarStyle: 'hidden',
      titleBarOverlay: {
        color: '#141417',
        symbolColor: '#d4d4d8',
        height: TITLEBAR_HEIGHT,
      },
    };
  }
  if (platform === 'darwin') {
    return {
      titleBarStyle: 'hidden',
      trafficLightPosition: { x: 12, y: 9 },
    };
  }
  return {
    titleBarStyle: 'hidden',
  };
}
