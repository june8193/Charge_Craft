import { describe, expect, it, vi } from 'vitest';
import {
  applyApplicationMenuPolicy,
  attachWindowShortcuts,
  buildWindowChromeOptions,
  classifyWindowShortcut,
  computeNextZoomLevel,
  configureWindowChrome,
  formatWindowTitle,
  MAX_ZOOM_LEVEL,
  MIN_ZOOM_LEVEL,
  type WindowShortcutInput,
} from '../../src/main/windowChrome';

function makeInput(overrides: Partial<WindowShortcutInput> = {}): WindowShortcutInput {
  return {
    type: 'keyDown',
    key: '',
    code: '',
    control: false,
    meta: false,
    shift: false,
    alt: false,
    ...overrides,
  };
}

describe('classifyWindowShortcut', () => {
  it('blocks DevTools and reload shortcuts on win32/linux', () => {
    expect(classifyWindowShortcut(makeInput({ key: 'F12', code: 'F12' }), 'win32')).toBe('block');
    expect(
      classifyWindowShortcut(
        makeInput({ key: 'I', code: 'KeyI', control: true, shift: true }),
        'win32',
      ),
    ).toBe('block');
    expect(
      classifyWindowShortcut(makeInput({ key: 'r', code: 'KeyR', control: true }), 'linux'),
    ).toBe('block');
    expect(
      classifyWindowShortcut(
        makeInput({ key: 'R', code: 'KeyR', control: true, shift: true }),
        'win32',
      ),
    ).toBe('block');
    expect(classifyWindowShortcut(makeInput({ key: 'F5', code: 'F5' }), 'win32')).toBe('block');
  });

  it('blocks DevTools and reload shortcuts on darwin', () => {
    expect(classifyWindowShortcut(makeInput({ key: 'F12', code: 'F12' }), 'darwin')).toBe('block');
    expect(
      classifyWindowShortcut(
        makeInput({ key: 'I', code: 'KeyI', meta: true, shift: true }),
        'darwin',
      ),
    ).toBe('block');
    expect(
      classifyWindowShortcut(
        makeInput({ key: 'i', code: 'KeyI', meta: true, alt: true }),
        'darwin',
      ),
    ).toBe('block');
    expect(
      classifyWindowShortcut(makeInput({ key: 'r', code: 'KeyR', meta: true }), 'darwin'),
    ).toBe('block');
    expect(
      classifyWindowShortcut(
        makeInput({ key: 'R', code: 'KeyR', meta: true, shift: true }),
        'darwin',
      ),
    ).toBe('block');
  });

  it('returns toggle-fullscreen for F11 without modifiers', () => {
    expect(classifyWindowShortcut(makeInput({ key: 'F11', code: 'F11' }), 'win32')).toBe(
      'toggle-fullscreen',
    );
    expect(
      classifyWindowShortcut(makeInput({ key: 'F11', code: 'F11', control: true }), 'win32'),
    ).toBe('pass');
  });

  it('classifies zoom-in, zoom-out, and zoom-reset shortcuts', () => {
    expect(
      classifyWindowShortcut(makeInput({ key: '=', code: 'Equal', control: true }), 'win32'),
    ).toBe('zoom-in');
    expect(
      classifyWindowShortcut(
        makeInput({ key: '+', code: 'Equal', control: true, shift: true }),
        'win32',
      ),
    ).toBe('zoom-in');
    expect(
      classifyWindowShortcut(makeInput({ key: '+', code: 'NumpadAdd', control: true }), 'linux'),
    ).toBe('zoom-in');
    expect(
      classifyWindowShortcut(makeInput({ key: '=', code: 'Equal', meta: true }), 'darwin'),
    ).toBe('zoom-in');

    expect(
      classifyWindowShortcut(makeInput({ key: '-', code: 'Minus', control: true }), 'win32'),
    ).toBe('zoom-out');
    expect(
      classifyWindowShortcut(
        makeInput({ key: '-', code: 'NumpadSubtract', control: true }),
        'win32',
      ),
    ).toBe('zoom-out');
    expect(
      classifyWindowShortcut(makeInput({ key: '-', code: 'Minus', meta: true }), 'darwin'),
    ).toBe('zoom-out');

    expect(
      classifyWindowShortcut(makeInput({ key: '0', code: 'Digit0', control: true }), 'win32'),
    ).toBe('zoom-reset');
    expect(
      classifyWindowShortcut(makeInput({ key: '0', code: 'Numpad0', control: true }), 'win32'),
    ).toBe('zoom-reset');
    expect(
      classifyWindowShortcut(makeInput({ key: '0', code: 'Digit0', meta: true }), 'darwin'),
    ).toBe('zoom-reset');
  });

  it('passes keyUp events, editing shortcuts, and plain keys', () => {
    expect(classifyWindowShortcut(makeInput({ type: 'keyUp', key: 'F12' }), 'win32')).toBe('pass');
    expect(
      classifyWindowShortcut(makeInput({ key: 'c', code: 'KeyC', control: true }), 'win32'),
    ).toBe('pass');
    expect(
      classifyWindowShortcut(makeInput({ key: 'v', code: 'KeyV', control: true }), 'win32'),
    ).toBe('pass');
    expect(
      classifyWindowShortcut(makeInput({ key: 'z', code: 'KeyZ', control: true }), 'win32'),
    ).toBe('pass');
    expect(
      classifyWindowShortcut(makeInput({ key: 'a', code: 'KeyA', control: true }), 'win32'),
    ).toBe('pass');
    expect(classifyWindowShortcut(makeInput({ key: 'a', code: 'KeyA' }), 'win32')).toBe('pass');
  });
});

describe('computeNextZoomLevel', () => {
  it('increments, decrements, clamps, and resets zoom level', () => {
    expect(computeNextZoomLevel(0, 'zoom-in')).toBe(0.5);
    expect(computeNextZoomLevel(MAX_ZOOM_LEVEL, 'zoom-in')).toBe(MAX_ZOOM_LEVEL);
    expect(computeNextZoomLevel(0, 'zoom-out')).toBe(-0.5);
    expect(computeNextZoomLevel(MIN_ZOOM_LEVEL, 'zoom-out')).toBe(MIN_ZOOM_LEVEL);
    expect(computeNextZoomLevel(1.5, 'zoom-reset')).toBe(0);
  });
});

describe('applyApplicationMenuPolicy', () => {
  it('sets application menu to null on win32 and linux', () => {
    const setApplicationMenu = vi.fn();
    const buildFromTemplate = vi.fn();

    applyApplicationMenuPolicy({ setApplicationMenu, buildFromTemplate }, 'win32');
    expect(setApplicationMenu).toHaveBeenCalledWith(null);
    expect(buildFromTemplate).not.toHaveBeenCalled();

    setApplicationMenu.mockClear();
    applyApplicationMenuPolicy({ setApplicationMenu, buildFromTemplate }, 'linux');
    expect(setApplicationMenu).toHaveBeenCalledWith(null);
  });

  it('sets minimal appMenu + editMenu on darwin', () => {
    const builtMenu = { id: 'minimal-darwin-menu' };
    const setApplicationMenu = vi.fn();
    const buildFromTemplate = vi.fn().mockReturnValue(builtMenu);

    applyApplicationMenuPolicy({ setApplicationMenu, buildFromTemplate }, 'darwin');

    expect(buildFromTemplate).toHaveBeenCalledWith([{ role: 'appMenu' }, { role: 'editMenu' }]);
    expect(setApplicationMenu).toHaveBeenCalledWith(builtMenu);
  });
});

describe('formatWindowTitle', () => {
  it('formats standard and prerelease versions', () => {
    expect(formatWindowTitle('1.0.0')).toBe('Charge Craft v1.0.0');
    expect(formatWindowTitle('1.2.3-rc.1')).toBe('Charge Craft v1.2.3-rc.1');
  });

  it('trims whitespace and avoids duplicate leading v', () => {
    expect(formatWindowTitle(' v1.0.0 ')).toBe('Charge Craft v1.0.0');
    expect(formatWindowTitle('V2.0.0')).toBe('Charge Craft v2.0.0');
  });

  it('falls back to app name when version is empty or undefined', () => {
    expect(formatWindowTitle('')).toBe('Charge Craft');
    expect(formatWindowTitle('   ')).toBe('Charge Craft');
    expect(formatWindowTitle(undefined)).toBe('Charge Craft');
  });
});

describe('attachWindowShortcuts and configureWindowChrome', () => {
  function createMockWindow() {
    let listener: ((event: { preventDefault: () => void }, input: WindowShortcutInput) => void) | undefined;
    let pageTitleListener: ((event: { preventDefault: () => void }) => void) | undefined;
    let fullscreen = false;
    let zoomLevel = 0;

    return {
      on: vi.fn((eventName: string, cb: typeof pageTitleListener) => {
        if (eventName === 'page-title-updated') {
          pageTitleListener = cb;
        }
      }),
      removeMenu: vi.fn(),
      isFullScreen: vi.fn(() => fullscreen),
      setFullScreen: vi.fn((next: boolean) => {
        fullscreen = next;
      }),
      webContents: {
        on: vi.fn((eventName: string, cb: typeof listener) => {
          if (eventName === 'before-input-event') {
            listener = cb;
          }
        }),
        getZoomLevel: vi.fn(() => zoomLevel),
        setZoomLevel: vi.fn((next: number) => {
          zoomLevel = next;
        }),
      },
      dispatchInput(input: WindowShortcutInput) {
        const preventDefault = vi.fn();
        listener?.({ preventDefault }, input);
        return { preventDefault };
      },
      dispatchPageTitleUpdated() {
        const preventDefault = vi.fn();
        pageTitleListener?.({ preventDefault });
        return { preventDefault };
      },
    };
  }

  it('prevents default for blocked shortcuts and handles F11 and zoom shortcuts', () => {
    const win = createMockWindow();
    attachWindowShortcuts(win, 'win32');

    expect(win.webContents.on).toHaveBeenCalledWith('before-input-event', expect.any(Function));

    // Blocked DevTools
    const f12 = win.dispatchInput(makeInput({ key: 'F12', code: 'F12' }));
    expect(f12.preventDefault).toHaveBeenCalledTimes(1);

    // Blocked Reload
    const ctrlR = win.dispatchInput(makeInput({ key: 'r', code: 'KeyR', control: true }));
    expect(ctrlR.preventDefault).toHaveBeenCalledTimes(1);

    // Passed normal shortcut
    const ctrlC = win.dispatchInput(makeInput({ key: 'c', code: 'KeyC', control: true }));
    expect(ctrlC.preventDefault).not.toHaveBeenCalled();

    // F11 toggles fullscreen
    const f11On = win.dispatchInput(makeInput({ key: 'F11', code: 'F11' }));
    expect(f11On.preventDefault).toHaveBeenCalledTimes(1);
    expect(win.setFullScreen).toHaveBeenCalledWith(true);

    const f11Off = win.dispatchInput(makeInput({ key: 'F11', code: 'F11' }));
    expect(f11Off.preventDefault).toHaveBeenCalledTimes(1);
    expect(win.setFullScreen).toHaveBeenLastCalledWith(false);

    // Zoom in / out / reset
    const zoomIn = win.dispatchInput(makeInput({ key: '=', code: 'Equal', control: true }));
    expect(zoomIn.preventDefault).toHaveBeenCalledTimes(1);
    expect(win.webContents.setZoomLevel).toHaveBeenLastCalledWith(0.5);

    const zoomOut = win.dispatchInput(makeInput({ key: '-', code: 'Minus', control: true }));
    expect(zoomOut.preventDefault).toHaveBeenCalledTimes(1);
    expect(win.webContents.setZoomLevel).toHaveBeenLastCalledWith(0);

    win.dispatchInput(makeInput({ key: '=', code: 'Equal', control: true }));
    const zoomReset = win.dispatchInput(makeInput({ key: '0', code: 'Digit0', control: true }));
    expect(zoomReset.preventDefault).toHaveBeenCalledTimes(1);
    expect(win.webContents.setZoomLevel).toHaveBeenLastCalledWith(0);
  });

  it('removes window menu on non-darwin and skips removeMenu on darwin', () => {
    const winWin32 = createMockWindow();
    configureWindowChrome(winWin32, 'win32');
    expect(winWin32.removeMenu).toHaveBeenCalledTimes(1);

    const winDarwin = createMockWindow();
    configureWindowChrome(winDarwin, 'darwin');
    expect(winDarwin.removeMenu).not.toHaveBeenCalled();
  });

  it('prevents page-title-updated from overwriting the window title', () => {
    const win = createMockWindow();
    configureWindowChrome(win, 'win32');

    expect(win.on).toHaveBeenCalledWith('page-title-updated', expect.any(Function));
    const result = win.dispatchPageTitleUpdated();
    expect(result.preventDefault).toHaveBeenCalledTimes(1);
  });
});

describe('buildWindowChromeOptions', () => {
  it('returns hidden titlebar and 32px dark titleBarOverlay on win32', () => {
    expect(buildWindowChromeOptions('win32')).toEqual({
      titleBarStyle: 'hidden',
      titleBarOverlay: {
        color: '#141417',
        symbolColor: '#d4d4d8',
        height: 32,
      },
    });
  });

  it('returns hidden titlebar and trafficLightPosition on darwin', () => {
    const opts = buildWindowChromeOptions('darwin');
    expect(opts.titleBarStyle).toBe('hidden');
    expect(opts.trafficLightPosition).toEqual({ x: 12, y: 9 });
    expect(opts.titleBarOverlay).toBeUndefined();
  });

  it('returns hidden titlebar without overlay or trafficLightPosition on linux', () => {
    expect(buildWindowChromeOptions('linux')).toEqual({
      titleBarStyle: 'hidden',
    });
  });
});
