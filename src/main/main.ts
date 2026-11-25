import { app, BrowserWindow, Menu, nativeImage } from 'electron';
import { join } from 'node:path';
import { LocalFsStorage } from './LocalFsStorage';
import { registerWorkspaceIpcHandlers } from './ipcHandlers';
import { applyApplicationMenuPolicy, configureWindowChrome, formatWindowTitle } from './windowChrome';

function resolveAppIcon() {
  const distIcon = nativeImage.createFromPath(join(__dirname, '../../dist/icon.png'));
  if (!distIcon.isEmpty()) {
    return distIcon;
  }
  const publicIcon = nativeImage.createFromPath(join(__dirname, '../../public/icon.png'));
  return publicIcon.isEmpty() ? undefined : publicIcon;
}

function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    backgroundColor: '#0b0f17',
    icon: resolveAppIcon(),
    title: formatWindowTitle(app.getVersion()),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: join(__dirname, 'preload.js'),
    },
  });

  configureWindowChrome(win);

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    void win.loadURL(devServerUrl);
  } else {
    void win.loadFile(join(__dirname, '../../dist/index.html'));
  }

  return win;
}

app.whenReady().then(() => {
  applyApplicationMenuPolicy(Menu);
  const storageRoot = join(app.getPath('userData'), 'workspace');
  const storage = new LocalFsStorage(storageRoot);
  registerWorkspaceIpcHandlers(storage);

  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
