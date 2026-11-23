import {
  InMemoryStorage,
  WorkspacePersistence,
  type StorageBackend,
  type ViewportSize,
} from '../core/persistence/WorkspacePersistence';
import { WorkspaceVfs } from '../core/vfs/WorkspaceVfs';
import { STARTER_FILES, SYSTEM_OVERLAY_FILES } from '../core/starter/starterFiles';
import type {
  WorkspaceBridgeApi,
  WorkspaceSavePayload,
  WorkspaceSnapshotDto,
} from './ipcContract';

export function createInMemoryWorkspaceBridge(): WorkspaceBridgeApi {
  const service = createWorkspaceService(new InMemoryStorage());
  return {
    loadWorkspace: (viewport) => service.load(viewport),
    saveWorkspace: (payload) => service.save(payload),
  };
}

export function createWorkspaceService(storage: StorageBackend) {
  const persistence = new WorkspacePersistence(storage);
  let activeVfs: WorkspaceVfs | null = null;

  return {
    async load(viewport: ViewportSize): Promise<WorkspaceSnapshotDto> {
      const loaded = await persistence.load({
        overlayFiles: SYSTEM_OVERLAY_FILES,
        starterFiles: STARTER_FILES,
        viewport,
      });
      activeVfs = loaded.vfs;
      return {
        playerFiles: activeVfs.getPlayerFiles(),
        layout: loaded.layout,
        stageProgress: loaded.stageProgress,
      };
    },

    async save(payload: WorkspaceSavePayload): Promise<WorkspaceSnapshotDto> {
      if (!activeVfs) {
        activeVfs = new WorkspaceVfs({
          overlayFiles: SYSTEM_OVERLAY_FILES,
          playerFiles: payload.playerFiles,
        });
      }

      for (const file of payload.playerFiles) {
        const existing = activeVfs.read(file.path);
        if (!existing || existing.content !== file.content) {
          activeVfs.write(file.path, file.content);
        }
      }

      await persistence.save({
        vfs: activeVfs,
        layout: payload.layout,
        stageProgress: payload.stageProgress,
      });

      return {
        playerFiles: activeVfs.getPlayerFiles(),
        layout: payload.layout,
        stageProgress: payload.stageProgress,
      };
    },
  };
}
