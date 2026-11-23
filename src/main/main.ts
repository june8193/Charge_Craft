import { app, BrowserWindow } from 'electron';
import { join } from 'node:path';
import { LocalFsStorage } from './LocalFsStorage';
import { registerWorkspaceIpcHandlers } from './ipcHandlers';

function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    backgroundColor: '#0b0f17',
    title: 'Charge Craft — EVSE Firmware Workbench',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: join(__dirname, 'preload.js'),
    },
  });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    void win.loadURL(devServerUrl);
  } else {
    void win.loadFile(join(__dirname, '../../dist/index.html'));
  }

  return win;
}

app.whenReady().then(() => {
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
