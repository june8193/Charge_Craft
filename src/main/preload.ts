import { contextBridge, ipcRenderer } from 'electron';
import {
  IPC_CHANNELS,
  type WorkspaceBridgeApi,
  type WorkspaceSavePayload,
} from './ipcContract';
import type { ViewportSize } from '../core/persistence/WorkspacePersistence';

const api: WorkspaceBridgeApi = {
  loadWorkspace: (viewport: ViewportSize) =>
    ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE_LOAD, viewport),
  saveWorkspace: (payload: WorkspaceSavePayload) =>
    ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE_SAVE, payload),
};

contextBridge.exposeInMainWorld('chargeCraftApi', api);
