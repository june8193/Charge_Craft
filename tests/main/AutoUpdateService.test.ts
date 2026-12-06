import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  AutoUpdateService,
  type AppUpdaterLike,
} from '../../src/main/AutoUpdateService';
import type { AppUpdateStatus } from '../../src/main/ipcContract';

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

describe('AutoUpdateService', () => {
  it('configures autoDownload and autoInstallOnAppQuit, starts idle, and runs startup check once when packaged', async () => {
    const { updater } = createFakeUpdater();
    const statuses: AppUpdateStatus[] = [];

    const service = new AutoUpdateService({
      updater,
      isPackaged: true,
      currentVersion: '2.0.0',
      onStatusChange: (status) => statuses.push(status),
    });

    expect(updater.autoDownload).toBe(true);
    expect(updater.autoInstallOnAppQuit).toBe(true);
    expect(service.getStatus()).toEqual({ state: 'idle' });

    await service.checkOnStartup();
    await service.checkOnStartup();

    expect(updater.checkForUpdates).toHaveBeenCalledTimes(1);
    expect(statuses[0]).toEqual({ state: 'checking', source: 'auto' });
  });

  it('skips startup auto check when app is not packaged', async () => {
    const { updater } = createFakeUpdater();
    const statuses: AppUpdateStatus[] = [];

    const service = new AutoUpdateService({
      updater,
      isPackaged: false,
      currentVersion: '2.0.0',
      onStatusChange: (status) => statuses.push(status),
    });

    const result = await service.checkOnStartup();

    expect(result).toEqual({ state: 'idle' });
    expect(updater.checkForUpdates).not.toHaveBeenCalled();
    expect(statuses).toHaveLength(0);
  });

  it('returns unsupported for manual check when app is not packaged', async () => {
    const { updater } = createFakeUpdater();
    const statuses: AppUpdateStatus[] = [];

    const service = new AutoUpdateService({
      updater,
      isPackaged: false,
      currentVersion: '2.0.0',
      onStatusChange: (status) => statuses.push(status),
    });

    const result = await service.checkForUpdates('manual');

    expect(result).toEqual({
      state: 'unsupported',
      reason: 'not-packaged',
      source: 'manual',
    });
    expect(updater.checkForUpdates).not.toHaveBeenCalled();
    expect(statuses).toEqual([result]);
  });

  it('ignores duplicate check requests while checking or downloading', async () => {
    const { updater, emit } = createFakeUpdater();
    let resolveCheck: (() => void) | undefined;
    updater.checkForUpdates = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveCheck = resolve;
        }),
    );

    const service = new AutoUpdateService({
      updater,
      isPackaged: true,
      currentVersion: '2.0.0',
    });

    const firstCheck = service.checkForUpdates('manual');
    const duplicateWhileChecking = await service.checkForUpdates('auto');
    expect(duplicateWhileChecking).toEqual({ state: 'checking', source: 'manual' });
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(1);

    resolveCheck?.();
    await firstCheck;

    emit('update-available', { version: '2.1.0' });
    emit('download-progress', { percent: 42 });

    const duplicateWhileDownloading = await service.checkForUpdates('manual');
    expect(duplicateWhileDownloading).toEqual({
      state: 'downloading',
      version: '2.1.0',
      percent: 42,
      source: 'manual',
    });
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(1);
  });

  it('promotes auto source to manual without restarting when checkForUpdates(manual) is called during checking, available, or downloading', async () => {
    for (const targetState of ['checking', 'available', 'downloading'] as const) {
      const { updater, emit } = createFakeUpdater();
      const statuses: AppUpdateStatus[] = [];
      let resolveCheck: (() => void) | undefined;
      updater.checkForUpdates = vi.fn(
        () =>
          new Promise<void>((resolve) => {
            resolveCheck = resolve;
          }),
      );

      const service = new AutoUpdateService({
        updater,
        isPackaged: true,
        currentVersion: '2.0.0',
        onStatusChange: (status) => statuses.push(status),
      });

      const startupPromise = service.checkForUpdates('auto');

      if (targetState === 'available' || targetState === 'downloading') {
        resolveCheck?.();
        await startupPromise;
        emit('update-available', { version: '2.1.0' });
      }
      if (targetState === 'downloading') {
        emit('download-progress', { percent: 37 });
      }

      const promoted = await service.checkForUpdates('manual');
      expect(promoted).toMatchObject({ state: targetState, source: 'manual' });
      expect(statuses[statuses.length - 1]).toEqual(promoted);
      expect(updater.checkForUpdates).toHaveBeenCalledTimes(1);

      if (targetState === 'checking') {
        resolveCheck?.();
        await startupPromise;
      }

      emit('update-downloaded', { version: '2.1.0' });
      expect(service.getStatus()).toEqual({
        state: 'downloaded',
        version: '2.1.0',
        source: 'manual',
      });
    }
  });

  it('transitions through available, clamped downloading, downloaded, up-to-date, and error states', async () => {
    const { updater, emit } = createFakeUpdater();
    const statuses: AppUpdateStatus[] = [];

    const service = new AutoUpdateService({
      updater,
      isPackaged: true,
      currentVersion: '2.0.0',
      onStatusChange: (status) => statuses.push(status),
    });

    await service.checkForUpdates('manual');
    emit('update-available', { version: '2.1.0' });
    emit('download-progress', { percent: -12 });
    expect(service.getStatus()).toEqual({
      state: 'downloading',
      version: '2.1.0',
      percent: 0,
      source: 'manual',
    });

    emit('download-progress', { percent: 145 });
    expect(service.getStatus()).toEqual({
      state: 'downloading',
      version: '2.1.0',
      percent: 100,
      source: 'manual',
    });

    emit('download-progress', { percent: Number.NaN });
    expect(service.getStatus()).toEqual({
      state: 'downloading',
      version: '2.1.0',
      percent: 0,
      source: 'manual',
    });

    emit('update-downloaded', { version: '2.1.0' });
    expect(service.getStatus()).toEqual({
      state: 'downloaded',
      version: '2.1.0',
      source: 'manual',
    });

    await service.checkForUpdates('auto');
    emit('update-not-available', { version: '2.0.0' });
    expect(service.getStatus()).toEqual({
      state: 'up-to-date',
      currentVersion: '2.0.0',
      source: 'auto',
    });

    await service.checkForUpdates('manual');
    emit('error', new Error('Network timeout'));
    expect(service.getStatus()).toEqual({
      state: 'error',
      message: 'Network timeout',
      source: 'manual',
    });

    updater.checkForUpdates = vi.fn(async () => {
      throw new Error('DNS failure');
    });
    const rejectedStatus = await service.checkForUpdates('manual');
    expect(rejectedStatus).toEqual({
      state: 'error',
      message: 'DNS failure',
      source: 'manual',
    });
  });

  it('closes auxiliary windows and calls quitAndInstall only when prepareQuitAndInstall approves', async () => {
    const { updater, emit } = createFakeUpdater();
    const callOrder: string[] = [];

    const service = new AutoUpdateService({
      updater,
      isPackaged: true,
      currentVersion: '2.0.0',
      prepareQuitAndInstall: async () => {
        callOrder.push('prepare');
        return true;
      },
      onBeforeQuitAndInstall: () => {
        callOrder.push('closeAux');
      },
    });
    updater.quitAndInstall = vi.fn(() => {
      callOrder.push('quitAndInstall');
    });

    await service.checkForUpdates('auto');
    emit('update-downloaded', { version: '2.1.0' });

    const result = await service.quitAndInstall();
    expect(result).toBe(true);
    expect(callOrder).toEqual(['prepare', 'closeAux', 'quitAndInstall']);
    expect(updater.quitAndInstall).toHaveBeenCalledWith(false, true);
  });

  it('aborts quitAndInstall and preserves downloaded state when prepareQuitAndInstall rejects', async () => {
    const { updater, emit } = createFakeUpdater();
    const onBeforeQuitAndInstall = vi.fn();

    const service = new AutoUpdateService({
      updater,
      isPackaged: true,
      currentVersion: '2.0.0',
      prepareQuitAndInstall: async () => false,
      onBeforeQuitAndInstall,
    });

    await service.checkForUpdates('manual');
    emit('update-downloaded', { version: '2.1.0' });

    const result = await service.quitAndInstall();
    expect(result).toBe(false);
    expect(onBeforeQuitAndInstall).not.toHaveBeenCalled();
    expect(updater.quitAndInstall).not.toHaveBeenCalled();
    expect(service.getStatus()).toEqual({
      state: 'downloaded',
      version: '2.1.0',
      source: 'manual',
    });
  });

  it('does not call quitAndInstall when no update has been downloaded', async () => {
    const { updater } = createFakeUpdater();
    const prepareQuitAndInstall = vi.fn(async () => true);
    const onBeforeQuitAndInstall = vi.fn();

    const service = new AutoUpdateService({
      updater,
      isPackaged: true,
      currentVersion: '2.0.0',
      prepareQuitAndInstall,
      onBeforeQuitAndInstall,
    });

    const result = await service.quitAndInstall();
    expect(result).toBe(false);
    expect(prepareQuitAndInstall).not.toHaveBeenCalled();
    expect(onBeforeQuitAndInstall).not.toHaveBeenCalled();
    expect(updater.quitAndInstall).not.toHaveBeenCalled();
  });
});

describe('NSIS one-click installer config', () => {
  it('configures package.json for one-click per-user NSIS installation without directory change', () => {
    const pkgPath = resolve(__dirname, '../../package.json');
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));

    expect(pkg.build?.nsis?.oneClick).toBe(true);
    expect(pkg.build?.nsis?.perMachine).toBe(false);
    expect(pkg.build?.nsis?.allowToChangeInstallationDirectory).toBeUndefined();
  });
});
