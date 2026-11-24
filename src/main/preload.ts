import { contextBridge, ipcRenderer } from 'electron';
import {
  IPC_CHANNELS,
  type WorkspaceBridgeApi,
  type WorkspaceSavePayload,
} from './ipcContract';
import type { BuildConfiguration } from '../core/build/BuildConfig';
import type { ViewportSize } from '../core/persistence/WorkspacePersistence';
import type { PlayerFileRecord } from '../core/vfs/WorkspaceVfs';

const api: WorkspaceBridgeApi = {
  loadWorkspace: (viewport: ViewportSize) =>
    ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE_LOAD, viewport),
  saveWorkspace: (payload: WorkspaceSavePayload) =>
    ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE_SAVE, payload),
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
  ) =>
    ipcRenderer.invoke(
      IPC_CHANNELS.BUILD_VERIFY,
      playerFiles,
      stageId,
      cachedMainObjectBytes,
      buildConfig,
    ),
};

contextBridge.exposeInMainWorld('chargeCraftApi', api);
