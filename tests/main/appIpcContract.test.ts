import { describe, expect, it, vi } from 'vitest';
import { InMemoryStorage } from '../../src/core/persistence/WorkspacePersistence';
import { IPC_CHANNELS } from '../../src/main/ipcContract';
import { registerWorkspaceIpcHandlers, type IpcMainLike } from '../../src/main/ipcHandlers';

function createFakeIpcMain() {
  const handlers = new Map<string, (event: unknown, ...args: any[]) => unknown>();
  const ipcMain: IpcMainLike = {
    handle: vi.fn((channel: string, listener: (event: unknown, ...args: any[]) => unknown) => {
      handlers.set(channel, listener);
    }),
    on: vi.fn(),
  };
  return {
    ipcMain,
    invoke: (channel: string, ...args: unknown[]) => {
      const handler = handlers.get(channel);
      if (!handler) {
        throw new Error(`No handler registered for ${channel}`);
      }
      return handler({}, ...args);
    },
  };
}

describe('App Menu IPC Contract', () => {
  it('registers APP_QUIT and APP_SHOW_VERSION IPC handlers', async () => {
    const { ipcMain, invoke } = createFakeIpcMain();
    const quitApp = vi.fn();
    const showVersionDialog = vi.fn();

    registerWorkspaceIpcHandlers(new InMemoryStorage(), {
      ipcMain,
      appVersion: '2.3.0',
      quitApp,
      showVersionDialog,
    });

    await invoke(IPC_CHANNELS.APP_QUIT);
    expect(quitApp).toHaveBeenCalledTimes(1);

    await invoke(IPC_CHANNELS.APP_SHOW_VERSION);
    expect(showVersionDialog).toHaveBeenCalledTimes(1);
    expect(showVersionDialog).toHaveBeenCalledWith({
      appVersion: '2.3.0',
      electronVersion: expect.any(String),
      chromeVersion: expect.any(String),
      nodeVersion: expect.any(String),
    });
  });

  it('exposes quitApp and showAppVersion on preload bridge', async () => {
    vi.resetModules();
    const exposedApis = new Map<string, Record<string, (...args: any[]) => any>>();
    const invokeMock = vi.fn(async () => undefined);

    vi.doMock('electron', () => ({
      contextBridge: {
        exposeInMainWorld: vi.fn((key: string, api: Record<string, (...args: any[]) => any>) => {
          exposedApis.set(key, api);
        }),
      },
      ipcRenderer: {
        invoke: invokeMock,
        send: vi.fn(),
        on: vi.fn(),
        removeListener: vi.fn(),
      },
    }));

    await import('../../src/main/preload');
    const api = exposedApis.get('chargeCraftApi');
    expect(api).toBeDefined();

    await api!.quitApp();
    await api!.showAppVersion();

    expect(invokeMock).toHaveBeenCalledWith(IPC_CHANNELS.APP_QUIT);
    expect(invokeMock).toHaveBeenCalledWith(IPC_CHANNELS.APP_SHOW_VERSION);
    vi.doUnmock('electron');
  });
});
