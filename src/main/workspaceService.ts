import {
  WorkspacePersistence,
  type StorageBackend,
  type ViewportSize,
} from '../core/persistence/WorkspacePersistence';
import { WorkspaceVfs } from '../core/vfs/WorkspaceVfs';
import { STARTER_FILES, SYSTEM_OVERLAY_FILES } from '../core/starter/starterFiles';
import type { WorkspaceSavePayload, WorkspaceSnapshotDto } from './ipcContract';

export function createWorkspaceService(storage: StorageBackend) {
  const persistence = new WorkspacePersistence(storage);

  return {
    async load(viewport: ViewportSize): Promise<WorkspaceSnapshotDto> {
      const loaded = await persistence.load({
        overlayFiles: SYSTEM_OVERLAY_FILES,
        starterFiles: STARTER_FILES,
        viewport,
      });
      return {
        playerFiles: loaded.vfs.getPlayerFiles(),
        layout: loaded.layout,
        stageProgress: loaded.stageProgress,
      };
    },

    async save(payload: WorkspaceSavePayload): Promise<WorkspaceSnapshotDto> {
      const vfs = new WorkspaceVfs({
        overlayFiles: SYSTEM_OVERLAY_FILES,
      });

      for (const file of payload.playerFiles) {
        vfs.write(file.path, file.content);
      }

      await persistence.save({
        vfs,
        layout: payload.layout,
        stageProgress: payload.stageProgress,
      });

      return {
        playerFiles: vfs.getPlayerFiles(),
        layout: payload.layout,
        stageProgress: payload.stageProgress,
      };
    },
  };
}
