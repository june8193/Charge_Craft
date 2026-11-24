import { BuildEngine, type BuildResult, type ToolchainRunner } from '../core/build/BuildEngine';
import {
  InMemoryStorage,
  WorkspacePersistence,
  type StorageBackend,
  type ViewportSize,
} from '../core/persistence/WorkspacePersistence';
import { WorkspaceVfs, type PlayerFileRecord } from '../core/vfs/WorkspaceVfs';
import {
  getSystemOverlayFilesForStage,
  STARTER_FILES,
  SYSTEM_OVERLAY_FILES,
} from '../core/starter/starterFiles';
import type {
  WorkspaceBridgeApi,
  WorkspaceSavePayload,
  WorkspaceSnapshotDto,
} from './ipcContract';

const NOOP_TOOLCHAIN: ToolchainRunner = {
  async runBuildPipeline() {
    return {
      ok: false,
      failedStage: 'compile',
      rawLog: 'Native compiler toolchain is not configured in this environment.',
    };
  },
  async runVerifyPipeline() {
    return {
      ok: false,
      failedStage: 'compile',
      rawLog: 'Native compiler toolchain is not configured in this environment.',
    };
  },
};

export function createInMemoryWorkspaceBridge(toolchain?: ToolchainRunner): WorkspaceBridgeApi {
  const service = createWorkspaceService(new InMemoryStorage(), toolchain);
  return {
    loadWorkspace: (viewport) => service.load(viewport),
    saveWorkspace: (payload) => service.save(payload),
    buildProject: (playerFiles, stageId) => service.build(playerFiles, stageId),
    buildVerify: (playerFiles, stageId, cachedMainObjectBytes) =>
      service.buildVerify(playerFiles, stageId, cachedMainObjectBytes),
  };
}

export function createWorkspaceService(storage: StorageBackend, toolchain?: ToolchainRunner) {
  const persistence = new WorkspacePersistence(storage);
  const buildEngine = new BuildEngine(toolchain ?? NOOP_TOOLCHAIN);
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

    async build(playerFiles: PlayerFileRecord[], stageId?: string): Promise<BuildResult> {
      const vfs = new WorkspaceVfs({
        overlayFiles: getSystemOverlayFilesForStage(stageId),
        playerFiles,
      });
      return buildEngine.build(vfs);
    },

    async buildVerify(
      playerFiles: PlayerFileRecord[],
      stageId: string,
      cachedMainObjectBytes?: Uint8Array,
    ): Promise<BuildResult> {
      const vfs = new WorkspaceVfs({
        overlayFiles: getSystemOverlayFilesForStage(stageId),
        playerFiles,
      });
      return buildEngine.buildVerify(vfs, stageId, cachedMainObjectBytes);
    },
  };
}
