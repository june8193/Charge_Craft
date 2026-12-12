import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type {
  AppUpdateStatus,
  AuxiliaryClosedEvent,
  AuxiliaryCommand,
  AuxiliarySyncState,
  AuxiliaryWindowTarget,
  BuildVerifyOptions,
  CreateSavePayload,
  IPC_CHANNELS as IpcChannelsContract,
  ImportSaveZipPayload,
  VerifyBuildProgressEvent,
  WorkspaceBridgeApi,
  WorkspaceSavePayload,
} from './ipcContract';
import type { BuildConfiguration } from '../core/build/BuildConfig';
import type { ViewportSize } from '../core/persistence/WorkspacePersistence';
import type { PlayerFileRecord } from '../core/vfs/WorkspaceVfs';

// Electron sandbox preload scripts cannot require() local relative modules at runtime.
const IPC_CHANNELS: typeof IpcChannelsContract = {
  WORKSPACE_LOAD: 'charge-craft:workspace:load',
  WORKSPACE_SAVE: 'charge-craft:workspace:save',
  WORKSPACE_RESET: 'charge-craft:workspace:reset',
  SAVES_LIST: 'charge-craft:saves:list',
  SAVES_CREATE: 'charge-craft:saves:create',
  SAVES_LOAD: 'charge-craft:saves:load',
  SAVES_RENAME: 'charge-craft:saves:rename',
  SAVES_DUPLICATE: 'charge-craft:saves:duplicate',
  SAVES_DELETE: 'charge-craft:saves:delete',
  SAVES_EXPORT_ZIP: 'charge-craft:saves:export-zip',
  SAVES_IMPORT_ZIP: 'charge-craft:saves:import-zip',
  BUILD_RUN: 'charge-craft:build:run',
  BUILD_VERIFY: 'charge-craft:build:verify',
  BUILD_VERIFY_PROGRESS_EVENT: 'charge-craft:build:verify-progress',
  AUX_OPEN: 'charge-craft:aux:open',
  AUX_CLOSE: 'charge-craft:aux:close',
  AUX_CLOSE_ALL: 'charge-craft:aux:close-all',
  AUX_CLOSED_EVENT: 'charge-craft:aux:closed',
  AUX_REQUEST_SYNC: 'charge-craft:aux:request-sync',
  AUX_SYNC_REQUESTED_EVENT: 'charge-craft:aux:sync-requested',
  AUX_STATE_SYNC: 'charge-craft:aux:state-sync',
  AUX_COMMAND: 'charge-craft:aux:command',
  APP_GET_VERSION: 'charge-craft:app:get-version',
  APP_QUIT: 'charge-craft:app:quit',
  APP_SHOW_VERSION: 'charge-craft:app:show-version',
  UPDATE_GET_STATUS: 'charge-craft:update:get-status',
  UPDATE_CHECK: 'charge-craft:update:check',
  UPDATE_QUIT_AND_INSTALL: 'charge-craft:update:quit-and-install',
  UPDATE_STATUS_EVENT: 'charge-craft:update:status',
};

function subscribeIpc<T>(channel: string, listener: (payload: T) => void): () => void {
  const wrapped = (_event: IpcRendererEvent, payload: T) => {
    listener(payload);
  };
  ipcRenderer.on(channel, wrapped);
  return () => {
    ipcRenderer.removeListener(channel, wrapped);
  };
}

const api: WorkspaceBridgeApi = {
  loadWorkspace: (viewport: ViewportSize) =>
    ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE_LOAD, viewport),
  saveWorkspace: (payload: WorkspaceSavePayload) =>
    ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE_SAVE, payload),
  resetWorkspace: (viewport: ViewportSize) =>
    ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE_RESET, viewport),
  listSaves: () => ipcRenderer.invoke(IPC_CHANNELS.SAVES_LIST),
  createSave: (payload?: CreateSavePayload) =>
    ipcRenderer.invoke(IPC_CHANNELS.SAVES_CREATE, payload),
  loadSave: (saveId: string, viewport?: ViewportSize) =>
    ipcRenderer.invoke(IPC_CHANNELS.SAVES_LOAD, saveId, viewport),
  renameSave: (saveId: string, newName: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.SAVES_RENAME, saveId, newName),
  duplicateSave: (saveId: string, newName?: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.SAVES_DUPLICATE, saveId, newName),
  deleteSave: (saveId: string) => ipcRenderer.invoke(IPC_CHANNELS.SAVES_DELETE, saveId),
  exportSaveZip: (saveId?: string) => ipcRenderer.invoke(IPC_CHANNELS.SAVES_EXPORT_ZIP, saveId),
  importSaveZip: (payload: ImportSaveZipPayload) =>
    ipcRenderer.invoke(IPC_CHANNELS.SAVES_IMPORT_ZIP, payload),
  buildProject: (
    playerFiles: PlayerFileRecord[],
    stageId?: string,
    buildConfig?: BuildConfiguration,
  ) => ipcRenderer.invoke(IPC_CHANNELS.BUILD_RUN, playerFiles, stageId, buildConfig),
  buildVerify: (
    playerFiles: PlayerFileRecord[],
    stageId: string,
    cachedMainObjectBytes?: Uint8Array,
    buildConfig?: BuildConfiguration,
    options?: BuildVerifyOptions,
  ) =>
    ipcRenderer.invoke(
      IPC_CHANNELS.BUILD_VERIFY,
      playerFiles,
      stageId,
      cachedMainObjectBytes,
      buildConfig,
      options,
    ),
  onBuildVerifyProgress: (listener) =>
    subscribeIpc<VerifyBuildProgressEvent>(IPC_CHANNELS.BUILD_VERIFY_PROGRESS_EVENT, listener),
  openAuxiliaryWindow: (target: AuxiliaryWindowTarget) =>
    ipcRenderer.invoke(IPC_CHANNELS.AUX_OPEN, target),
  closeAuxiliaryWindow: (windowId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.AUX_CLOSE, windowId),
  closeAllAuxiliaryWindows: () =>
    ipcRenderer.invoke(IPC_CHANNELS.AUX_CLOSE_ALL),
  requestAuxiliarySync: (windowId: string) =>
    ipcRenderer.send(IPC_CHANNELS.AUX_REQUEST_SYNC, windowId),
  syncAuxiliaryState: (state: AuxiliarySyncState) =>
    ipcRenderer.send(IPC_CHANNELS.AUX_STATE_SYNC, state),
  sendAuxiliaryCommand: (command: AuxiliaryCommand) =>
    ipcRenderer.send(IPC_CHANNELS.AUX_COMMAND, command),
  onAuxiliaryStateSync: (listener) =>
    subscribeIpc<AuxiliarySyncState>(IPC_CHANNELS.AUX_STATE_SYNC, listener),
  onAuxiliaryCommand: (listener) =>
    subscribeIpc<AuxiliaryCommand>(IPC_CHANNELS.AUX_COMMAND, listener),
  onAuxiliaryClosed: (listener) =>
    subscribeIpc<AuxiliaryClosedEvent>(IPC_CHANNELS.AUX_CLOSED_EVENT, listener),
  onAuxiliarySyncRequested: (listener) =>
    subscribeIpc<string>(IPC_CHANNELS.AUX_SYNC_REQUESTED_EVENT, listener),
  getAppVersion: () => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_VERSION),
  quitApp: () => ipcRenderer.invoke(IPC_CHANNELS.APP_QUIT),
  showAppVersion: () => ipcRenderer.invoke(IPC_CHANNELS.APP_SHOW_VERSION),
  getUpdateStatus: () => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_GET_STATUS),
  checkForUpdates: () => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_CHECK),
  quitAndInstallUpdate: () => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_QUIT_AND_INSTALL),
  onUpdateStatus: (listener) =>
    subscribeIpc<AppUpdateStatus>(IPC_CHANNELS.UPDATE_STATUS_EVENT, listener),
};

contextBridge.exposeInMainWorld('chargeCraftApi', api);
