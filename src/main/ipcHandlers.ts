import { ipcMain } from 'electron';
import type { StorageBackend, ViewportSize } from '../core/persistence/WorkspacePersistence';
import type { PlayerFileRecord } from '../core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from './CompilerToolchain';
import { IPC_CHANNELS, type WorkspaceSavePayload } from './ipcContract';
import { createWorkspaceService } from './workspaceService';

export function registerWorkspaceIpcHandlers(storage: StorageBackend): void {
  const service = createWorkspaceService(storage, new NativeCompilerToolchain());

  ipcMain.handle(IPC_CHANNELS.WORKSPACE_LOAD, async (_event, viewport: ViewportSize) => {
    return service.load(viewport);
  });

  ipcMain.handle(IPC_CHANNELS.WORKSPACE_SAVE, async (_event, payload: WorkspaceSavePayload) => {
    return service.save(payload);
  });

  ipcMain.handle(
    IPC_CHANNELS.BUILD_RUN,
    async (_event, playerFiles: PlayerFileRecord[], stageId?: string) => {
      return service.build(playerFiles, stageId);
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.BUILD_VERIFY,
    async (
      _event,
      playerFiles: PlayerFileRecord[],
      stageId: string,
      cachedMainObjectBytes?: Uint8Array,
    ) => {
      return service.buildVerify(playerFiles, stageId, cachedMainObjectBytes);
    },
  );
}
