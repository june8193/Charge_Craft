import { app, BrowserWindow, Menu, nativeImage } from 'electron';
import { autoUpdater } from 'electron-updater';
import { join } from 'node:path';
import { AutoUpdateService } from './AutoUpdateService';
import { AuxiliaryWindowManager } from './AuxiliaryWindowManager';
import { IPC_CHANNELS, type AuxiliaryWindowTarget } from './ipcContract';
import { LocalFsStorage } from './LocalFsStorage';
import { registerWorkspaceIpcHandlers } from './ipcHandlers';
import {
  buildBrowserWindowRuntimeOptions,
  resolveElectronRuntimeOptions,
} from './runtimeOptions';
import {
  applyApplicationMenuPolicy,
  buildWindowChromeOptions,
  configureWindowChrome,
  formatWindowTitle,
} from './windowChrome';

const runtimeOptions = resolveElectronRuntimeOptions(process.env, app.getPath('userData'));
if (runtimeOptions.customUserDataDir) {
  app.setPath('userData', runtimeOptions.customUserDataDir);
}
if (runtimeOptions.headlessWindow) {
  // Keep requestAnimationFrame active in hidden (show: false) windows for simulation & Playwright stability checks.
  app.commandLine.appendSwitch('disable-gpu');
  app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
  app.commandLine.appendSwitch('disable-renderer-backgrounding');
  app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
}

function resolveAppIcon() {
  const distIcon = nativeImage.createFromPath(join(__dirname, '../../dist/icon.png'));
  if (!distIcon.isEmpty()) {
    return distIcon;
  }
  const publicIcon = nativeImage.createFromPath(join(__dirname, '../../public/icon.png'));
  return publicIcon.isEmpty() ? undefined : publicIcon;
}

function formatAuxiliaryTitle(target: AuxiliaryWindowTarget): string {
  const suffix =
    target.kind === 'file'
      ? target.path
      : target.kind === 'doc'
        ? `Docs: ${target.sectionId}`
        : 'Oscilloscope';
  return `${formatWindowTitle(app.getVersion())} — ${suffix}`;
}

function loadRendererEntry(
  win: BrowserWindow,
  query?: Record<string, string>,
): void {
  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    const url = new URL(devServerUrl);
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        url.searchParams.set(k, v);
      }
    }
    void win.loadURL(url.toString());
  } else {
    void win.loadFile(join(__dirname, '../../dist/index.html'), query ? { query } : undefined);
  }
}

function buildCommonBrowserWindowOptions(
  title: string,
): Electron.BrowserWindowConstructorOptions {
  const { webPreferences: runtimeWebPreferences, ...windowRuntimeOptions } =
    buildBrowserWindowRuntimeOptions(runtimeOptions.headlessWindow);
  return {
    backgroundColor: '#0b0f17',
    icon: resolveAppIcon(),
    title,
    ...buildWindowChromeOptions(),
    ...windowRuntimeOptions,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: join(__dirname, 'preload.js'),
      ...runtimeWebPreferences,
    },
  };
}

function createAuxiliaryBrowserWindow(
  target: AuxiliaryWindowTarget,
  windowId: string,
): BrowserWindow {
  const win = new BrowserWindow({
    width: target.kind === 'scope' ? 860 : 780,
    height: target.kind === 'scope' ? 420 : 640,
    minWidth: 480,
    minHeight: 300,
    ...buildCommonBrowserWindowOptions(formatAuxiliaryTitle(target)),
  });

  configureWindowChrome(win);
  loadRendererEntry(win, {
    auxWindowId: windowId,
    auxTarget: JSON.stringify(target),
  });

  return win;
}

function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    ...buildCommonBrowserWindowOptions(formatWindowTitle(app.getVersion())),
  });

  configureWindowChrome(win);
  loadRendererEntry(win);

  return win;
}

app.whenReady().then(() => {
  applyApplicationMenuPolicy(Menu);
  const storage = new LocalFsStorage(runtimeOptions.storageRoot);
  let mainWindow: BrowserWindow | null = null;

  const auxManager = new AuxiliaryWindowManager({
    headless: runtimeOptions.headlessWindow,
    createWindow: (target, windowId) => createAuxiliaryBrowserWindow(target, windowId),
    onAuxiliaryClosed: (event) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(IPC_CHANNELS.AUX_CLOSED_EVENT, event);
      }
    },
  });

  const updateService = new AutoUpdateService({
    updater: autoUpdater,
    isPackaged: app.isPackaged,
    currentVersion: app.getVersion(),
    onStatusChange: (status) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(IPC_CHANNELS.UPDATE_STATUS_EVENT, status);
      }
    },
    onBeforeQuitAndInstall: () => {
      auxManager.closeAll();
    },
  });

  registerWorkspaceIpcHandlers(storage, {
    auxManager,
    getMainWindow: () => mainWindow,
    updateService,
    appVersion: app.getVersion(),
  });

  const openMain = () => {
    mainWindow = createMainWindow();
    auxManager.attachMainWindow(mainWindow);
    mainWindow.on('closed', () => {
      mainWindow = null;
    });
  };

  openMain();
  if (!runtimeOptions.disableAutoUpdate) {
    void updateService.checkOnStartup();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      openMain();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
