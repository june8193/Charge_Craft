import { ipcMain } from 'electron';
import type { BuildConfiguration } from '../core/build/BuildConfig';
import type { StorageBackend, ViewportSize } from '../core/persistence/WorkspacePersistence';
import type { PlayerFileRecord } from '../core/vfs/WorkspaceVfs';
import type { AutoUpdateService } from './AutoUpdateService';
import type { AuxiliaryBrowserWindowLike, AuxiliaryWindowManager } from './AuxiliaryWindowManager';
import { NativeCompilerToolchain } from './CompilerToolchain';
import {
  IPC_CHANNELS,
  type AuxiliaryCommand,
  type AuxiliarySyncState,
  type AuxiliaryWindowTarget,
  type WorkspaceSavePayload,
} from './ipcContract';
import { createWorkspaceService } from './workspaceService';

export interface IpcMainLike {
  handle(channel: string, listener: (event: unknown, ...args: any[]) => unknown): void;
  on(channel: string, listener: (event: unknown, ...args: any[]) => void): void;
}

export interface WorkspaceIpcOptions {
  auxManager?: AuxiliaryWindowManager;
  getMainWindow?: () => AuxiliaryBrowserWindowLike | null;
  updateService?: AutoUpdateService;
  appVersion?: string;
  ipcMain?: IpcMainLike;
}

export function registerWorkspaceIpcHandlers(
  storage: StorageBackend,
  options: WorkspaceIpcOptions = {},
): void {
  const ipc = options.ipcMain ?? ipcMain;
  const service = createWorkspaceService(storage, new NativeCompilerToolchain());

  ipc.handle(IPC_CHANNELS.WORKSPACE_LOAD, async (_event, viewport: ViewportSize) => {
    return service.load(viewport);
  });

  ipc.handle(IPC_CHANNELS.WORKSPACE_SAVE, async (_event, payload: WorkspaceSavePayload) => {
    return service.save(payload);
  });

  ipc.handle(
    IPC_CHANNELS.BUILD_RUN,
    async (
      _event,
      playerFiles: PlayerFileRecord[],
      stageId?: string,
      buildConfig?: BuildConfiguration,
    ) => {
      return service.build(playerFiles, stageId, buildConfig);
    },
  );

  ipc.handle(
    IPC_CHANNELS.BUILD_VERIFY,
    async (
      _event,
      playerFiles: PlayerFileRecord[],
      stageId: string,
      cachedMainObjectBytes?: Uint8Array,
      buildConfig?: BuildConfiguration,
    ) => {
      return service.buildVerify(playerFiles, stageId, cachedMainObjectBytes, buildConfig);
    },
  );

  ipc.handle(IPC_CHANNELS.AUX_OPEN, (_event, target: AuxiliaryWindowTarget) => {
    if (!options.auxManager) {
      throw new Error('AuxiliaryWindowManager is not configured.');
    }
    return options.auxManager.openAuxiliaryWindow(target);
  });

  ipc.handle(IPC_CHANNELS.AUX_CLOSE, (_event, windowId: string) => {
    return options.auxManager?.closeAuxiliaryWindow(windowId) ?? false;
  });

  ipc.on(IPC_CHANNELS.AUX_REQUEST_SYNC, (_event, windowId: string) => {
    const mainWin = options.getMainWindow?.();
    if (mainWin && !mainWin.isDestroyed()) {
      mainWin.webContents.send(IPC_CHANNELS.AUX_SYNC_REQUESTED_EVENT, windowId);
    }
  });

  ipc.on(IPC_CHANNELS.AUX_STATE_SYNC, (_event, state: AuxiliarySyncState) => {
    options.auxManager?.broadcastToAuxiliaries(IPC_CHANNELS.AUX_STATE_SYNC, state);
  });

  ipc.on(IPC_CHANNELS.AUX_COMMAND, (_event, command: AuxiliaryCommand) => {
    const mainWin = options.getMainWindow?.();
    if (mainWin && !mainWin.isDestroyed()) {
      mainWin.webContents.send(IPC_CHANNELS.AUX_COMMAND, command);
    }
  });

  ipc.handle(IPC_CHANNELS.APP_GET_VERSION, () => {
    return options.updateService?.getCurrentVersion() ?? options.appVersion ?? '';
  });

  ipc.handle(IPC_CHANNELS.UPDATE_GET_STATUS, () => {
    return options.updateService?.getStatus() ?? { state: 'idle' };
  });

  ipc.handle(IPC_CHANNELS.UPDATE_CHECK, async () => {
    if (!options.updateService) {
      return { state: 'unsupported', reason: 'not-packaged', source: 'manual' };
    }
    return options.updateService.checkForUpdates('manual');
  });

  ipc.handle(IPC_CHANNELS.UPDATE_QUIT_AND_INSTALL, async () => {
    if (!options.updateService) {
      return false;
    }
    return options.updateService.quitAndInstall();
  });
}
