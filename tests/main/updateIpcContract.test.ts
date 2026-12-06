import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { InMemoryStorage } from '../../src/core/persistence/WorkspacePersistence';
import { AutoUpdateService, type AppUpdaterLike } from '../../src/main/AutoUpdateService';
import { IPC_CHANNELS, type AppUpdateStatus } from '../../src/main/ipcContract';
import { registerWorkspaceIpcHandlers, type IpcMainLike } from '../../src/main/ipcHandlers';

function createFakeUpdater() {
  const listeners = new Map<string, Array<(...args: any[]) => void>>();
  const updater: AppUpdaterLike = {
    autoDownload: false,
    autoInstallOnAppQuit: false,
    on: vi.fn((event: string, listener: (...args: any[]) => void) => {
      const list = listeners.get(event) ?? [];
      list.push(listener);
      listeners.set(event, list);
      return updater;
    }),
    checkForUpdates: vi.fn(async () => null),
    quitAndInstall: vi.fn(),
  };
  return {
    updater,
    emit(event: string, ...args: unknown[]) {
      for (const listener of listeners.get(event) ?? []) {
        listener(...args);
      }
    },
  };
}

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

describe('Auto-Update IPC Contract', () => {
  it('registers app version and update IPC handlers wired to AutoUpdateService', async () => {
    const { updater, emit } = createFakeUpdater();
    const { ipcMain, invoke } = createFakeIpcMain();
    const statuses: AppUpdateStatus[] = [];

    const updateService = new AutoUpdateService({
      updater,
      isPackaged: true,
      currentVersion: '2.0.0',
      onStatusChange: (status) => statuses.push(status),
    });

    registerWorkspaceIpcHandlers(new InMemoryStorage(), {
      ipcMain,
      updateService,
      appVersion: '2.0.0',
    });

    expect(await invoke(IPC_CHANNELS.APP_GET_VERSION)).toBe('2.0.0');
    expect(await invoke(IPC_CHANNELS.UPDATE_GET_STATUS)).toEqual({ state: 'idle' });

    const checkResult = await invoke(IPC_CHANNELS.UPDATE_CHECK);
    expect(checkResult).toEqual({ state: 'checking', source: 'manual' });
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(1);

    emit('update-downloaded', { version: '2.1.0' });
    expect(await invoke(IPC_CHANNELS.UPDATE_GET_STATUS)).toEqual({
      state: 'downloaded',
      version: '2.1.0',
      source: 'manual',
    });

    const installed = await invoke(IPC_CHANNELS.UPDATE_QUIT_AND_INSTALL);
    expect(installed).toBe(true);
    expect(updater.quitAndInstall).toHaveBeenCalledTimes(1);
    expect(statuses.length).toBeGreaterThanOrEqual(2);
  });

  it('exposes preload update bridge methods wired to the update IPC channels', async () => {
    vi.resetModules();
    const exposedApis = new Map<string, Record<string, (...args: any[]) => any>>();
    const listeners = new Map<string, Array<(...args: any[]) => void>>();
    const invokeMock = vi.fn(async (channel: string) => {
      if (channel === IPC_CHANNELS.APP_GET_VERSION) return '2.0.0';
      if (channel === IPC_CHANNELS.UPDATE_GET_STATUS) return { state: 'idle' };
      if (channel === IPC_CHANNELS.UPDATE_CHECK) return { state: 'checking', source: 'manual' };
      if (channel === IPC_CHANNELS.UPDATE_QUIT_AND_INSTALL) return true;
      return undefined;
    });

    vi.doMock('electron', () => ({
      contextBridge: {
        exposeInMainWorld: vi.fn((key: string, api: Record<string, (...args: any[]) => any>) => {
          exposedApis.set(key, api);
        }),
      },
      ipcRenderer: {
        invoke: invokeMock,
        send: vi.fn(),
        on: vi.fn((channel: string, listener: (...args: any[]) => void) => {
          const list = listeners.get(channel) ?? [];
          list.push(listener);
          listeners.set(channel, list);
        }),
        removeListener: vi.fn((channel: string, listener: (...args: any[]) => void) => {
          const list = listeners.get(channel) ?? [];
          listeners.set(
            channel,
            list.filter((fn) => fn !== listener),
          );
        }),
      },
    }));

    await import('../../src/main/preload');
    const api = exposedApis.get('chargeCraftApi');
    expect(api).toBeDefined();

    expect(await api!.getAppVersion()).toBe('2.0.0');
    expect(await api!.getUpdateStatus()).toEqual({ state: 'idle' });
    expect(await api!.checkForUpdates()).toEqual({ state: 'checking', source: 'manual' });
    expect(await api!.quitAndInstallUpdate()).toBe(true);

    expect(invokeMock).toHaveBeenCalledWith(IPC_CHANNELS.APP_GET_VERSION);
    expect(invokeMock).toHaveBeenCalledWith(IPC_CHANNELS.UPDATE_GET_STATUS);
    expect(invokeMock).toHaveBeenCalledWith(IPC_CHANNELS.UPDATE_CHECK);
    expect(invokeMock).toHaveBeenCalledWith(IPC_CHANNELS.UPDATE_QUIT_AND_INSTALL);

    const received: AppUpdateStatus[] = [];
    const unsubscribe = api!.onUpdateStatus((status: AppUpdateStatus) => received.push(status));
    for (const listener of listeners.get(IPC_CHANNELS.UPDATE_STATUS_EVENT) ?? []) {
      listener({}, { state: 'downloaded', version: '2.1.0', source: 'auto' });
    }
    expect(received).toEqual([{ state: 'downloaded', version: '2.1.0', source: 'auto' }]);

    unsubscribe();
    for (const listener of listeners.get(IPC_CHANNELS.UPDATE_STATUS_EVENT) ?? []) {
      listener({}, { state: 'up-to-date', currentVersion: '2.0.0', source: 'manual' });
    }
    expect(received).toHaveLength(1);
    vi.doUnmock('electron');
  });

  it('keeps preload.ts free of runtime relative imports so Electron sandbox can load it', () => {
    const preloadSource = readFileSync(resolve(__dirname, '../../src/main/preload.ts'), 'utf8');
    const runtimeRelativeImports = Array.from(
      preloadSource.matchAll(/^\s*import\s+(?!type\b)[^;]*?\bfrom\s+(['"]\..*?\1)/gm),
      (m) => m[0],
    );

    expect(runtimeRelativeImports).toEqual([]);
  });
});
