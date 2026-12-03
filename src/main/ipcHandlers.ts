import { ipcMain } from 'electron';
import type { BuildConfiguration } from '../core/build/BuildConfig';
import type { StorageBackend, ViewportSize } from '../core/persistence/WorkspacePersistence';
import type { PlayerFileRecord } from '../core/vfs/WorkspaceVfs';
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

export interface WorkspaceIpcOptions {
  auxManager?: AuxiliaryWindowManager;
  getMainWindow?: () => AuxiliaryBrowserWindowLike | null;
}

export function registerWorkspaceIpcHandlers(
  storage: StorageBackend,
  options: WorkspaceIpcOptions = {},
): void {
  const service = createWorkspaceService(storage, new NativeCompilerToolchain());

  ipcMain.handle(IPC_CHANNELS.WORKSPACE_LOAD, async (_event, viewport: ViewportSize) => {
    return service.load(viewport);
  });

  ipcMain.handle(IPC_CHANNELS.WORKSPACE_SAVE, async (_event, payload: WorkspaceSavePayload) => {
    return service.save(payload);
  });

  ipcMain.handle(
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

  ipcMain.handle(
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

  ipcMain.handle(IPC_CHANNELS.AUX_OPEN, (_event, target: AuxiliaryWindowTarget) => {
    if (!options.auxManager) {
      throw new Error('AuxiliaryWindowManager is not configured.');
    }
    return options.auxManager.openAuxiliaryWindow(target);
  });

  ipcMain.handle(IPC_CHANNELS.AUX_CLOSE, (_event, windowId: string) => {
    return options.auxManager?.closeAuxiliaryWindow(windowId) ?? false;
  });

  ipcMain.on(IPC_CHANNELS.AUX_REQUEST_SYNC, (_event, windowId: string) => {
    const mainWin = options.getMainWindow?.();
    if (mainWin && !mainWin.isDestroyed()) {
      mainWin.webContents.send(IPC_CHANNELS.AUX_SYNC_REQUESTED_EVENT, windowId);
    }
  });

  ipcMain.on(IPC_CHANNELS.AUX_STATE_SYNC, (_event, state: AuxiliarySyncState) => {
    options.auxManager?.broadcastToAuxiliaries(IPC_CHANNELS.AUX_STATE_SYNC, state);
  });

  ipcMain.on(IPC_CHANNELS.AUX_COMMAND, (_event, command: AuxiliaryCommand) => {
    const mainWin = options.getMainWindow?.();
    if (mainWin && !mainWin.isDestroyed()) {
      mainWin.webContents.send(IPC_CHANNELS.AUX_COMMAND, command);
    }
  });
}
