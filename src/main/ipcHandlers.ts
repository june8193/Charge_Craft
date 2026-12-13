import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import type { BuildConfiguration } from '../core/build/BuildConfig';
import type { ViewportSize } from '../core/persistence/DockedWorkbenchLayout';
import type { StorageBackend } from '../core/persistence/StorageBackend';
import type { PlayerFileRecord } from '../core/vfs/WorkspaceVfs';
import type { AutoUpdateService } from './AutoUpdateService';
import type { AuxiliaryBrowserWindowLike, AuxiliaryWindowManager } from './AuxiliaryWindowManager';
import { NativeCompilerToolchain } from './CompilerToolchain';
import {
  IPC_CHANNELS,
  type AuxiliaryCommand,
  type AuxiliarySyncState,
  type AuxiliaryWindowTarget,
  type BuildVerifyOptions,
  type CreateSavePayload,
  type ImportSaveZipPayload,
  type VerifyBuildProgressEvent,
  type WorkspaceSavePayload,
} from './ipcContract';
import { buildEngineVerifyOptions, createWorkspaceService } from './workspaceService';

export interface IpcMainLike {
  handle(channel: string, listener: (event: unknown, ...args: any[]) => unknown): void;
  on(channel: string, listener: (event: unknown, ...args: any[]) => void): void;
}

export interface AppVersionDialogInfo {
  appVersion: string;
  electronVersion: string;
  chromeVersion: string;
  nodeVersion: string;
}

export interface WorkspaceIpcOptions {
  auxManager?: AuxiliaryWindowManager;
  getMainWindow?: () => AuxiliaryBrowserWindowLike | null;
  updateService?: AutoUpdateService;
  appVersion?: string;
  ipcMain?: IpcMainLike;
  quitApp?: () => void;
  showVersionDialog?: (info: AppVersionDialogInfo) => Promise<void> | void;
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

  ipc.handle(IPC_CHANNELS.WORKSPACE_RESET, async (_event, viewport: ViewportSize) => {
    return service.reset(viewport);
  });

  ipc.handle(IPC_CHANNELS.SAVES_LIST, async () => {
    return service.listSaves();
  });

  ipc.handle(IPC_CHANNELS.SAVES_CREATE, async (_event, payload?: CreateSavePayload) => {
    return service.createSave(payload);
  });

  ipc.handle(IPC_CHANNELS.SAVES_LOAD, async (_event, saveId: string, viewport?: ViewportSize) => {
    return service.loadSave(saveId, viewport);
  });

  ipc.handle(IPC_CHANNELS.SAVES_RENAME, async (_event, saveId: string, newName: string) => {
    return service.renameSave(saveId, newName);
  });

  ipc.handle(IPC_CHANNELS.SAVES_DUPLICATE, async (_event, saveId: string, newName?: string) => {
    return service.duplicateSave(saveId, newName);
  });

  ipc.handle(IPC_CHANNELS.SAVES_DELETE, async (_event, saveId: string) => {
    return service.deleteSave(saveId);
  });

  ipc.handle(IPC_CHANNELS.SAVES_EXPORT_ZIP, async (_event, saveId?: string) => {
    return service.exportSaveZip(saveId);
  });

  ipc.handle(IPC_CHANNELS.SAVES_IMPORT_ZIP, async (_event, payload: ImportSaveZipPayload) => {
    return service.importSaveZip(payload);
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
      event,
      playerFiles: PlayerFileRecord[],
      stageId: string,
      buildConfig?: BuildConfiguration,
      buildOptions?: BuildVerifyOptions,
    ) => {
      const verifyRunId = buildOptions?.verifyRunId;
      const emitProgress = verifyRunId
        ? (phase: VerifyBuildProgressEvent['phase']) => {
            const payload: VerifyBuildProgressEvent = { verifyRunId, stageId, phase };
            const mainWin = options.getMainWindow?.();
            if (mainWin && !mainWin.isDestroyed()) {
              mainWin.webContents.send(IPC_CHANNELS.BUILD_VERIFY_PROGRESS_EVENT, payload);
              return;
            }
            const sender = (
              event as {
                sender?: {
                  send?: (channel: string, data: unknown) => void;
                  isDestroyed?: () => boolean;
                };
              } | null
            )?.sender;
            if (sender && typeof sender.send === 'function' && !sender.isDestroyed?.()) {
              sender.send(IPC_CHANNELS.BUILD_VERIFY_PROGRESS_EVENT, payload);
            }
          }
        : undefined;
      return service.buildVerify(
        playerFiles,
        stageId,
        buildConfig,
        buildEngineVerifyOptions(emitProgress, buildOptions?.overlayStageId),
      );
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

  ipc.handle(IPC_CHANNELS.AUX_CLOSE_ALL, () => {
    return options.auxManager?.closeAll({ notifyClosed: true }) ?? 0;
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

  ipc.handle(IPC_CHANNELS.APP_QUIT, () => {
    const quit = options.quitApp ?? (() => app.quit());
    quit();
  });

  ipc.handle(IPC_CHANNELS.APP_SHOW_VERSION, async () => {
    const info: AppVersionDialogInfo = {
      appVersion: options.updateService?.getCurrentVersion() ?? options.appVersion ?? '',
      electronVersion: process.versions.electron ?? '',
      chromeVersion: process.versions.chrome ?? '',
      nodeVersion: process.versions.node ?? '',
    };
    if (options.showVersionDialog) {
      await options.showVersionDialog(info);
      return;
    }
    const dialogOptions = {
      type: 'info' as const,
      title: 'Charge Craft 버전 정보',
      message: info.appVersion ? `Charge Craft v${info.appVersion}` : 'Charge Craft',
      detail: [
        `Electron: ${info.electronVersion}`,
        `Chromium: ${info.chromeVersion}`,
        `Node.js: ${info.nodeVersion}`,
      ].join('\n'),
    };
    const mainWin = options.getMainWindow?.();
    if (mainWin && !mainWin.isDestroyed() && mainWin instanceof BrowserWindow) {
      await dialog.showMessageBox(mainWin, dialogOptions);
    } else {
      await dialog.showMessageBox(dialogOptions);
    }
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
