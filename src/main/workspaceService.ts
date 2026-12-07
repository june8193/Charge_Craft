import { isBuildStage4Active, type BuildConfiguration } from '../core/build/BuildConfig';
import { BuildEngine, type BuildResult, type ToolchainRunner } from '../core/build/BuildEngine';
import type { IncrementalBuildCache } from '../core/build/MakeSubsetRunner';
import { CurriculumRegistry } from '../core/curriculum/CurriculumRegistry';
import { normalizeStageId } from '../core/curriculum/curriculumData';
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
import {
  AuxiliaryWindowManager,
  type AuxiliaryBrowserWindowLike,
} from './AuxiliaryWindowManager';
import type {
  AppUpdateStatus,
  AuxiliaryClosedEvent,
  AuxiliaryCommand,
  AuxiliarySyncState,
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

function createSubscribable<T>() {
  const listeners = new Set<(payload: T) => void>();
  return {
    emit(payload: T) {
      for (const listener of [...listeners]) {
        listener(payload);
      }
    },
    subscribe(listener: (payload: T) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export function createInMemoryWorkspaceBridge(toolchain?: ToolchainRunner): WorkspaceBridgeApi {
  const service = createWorkspaceService(new InMemoryStorage(), toolchain);
  const stateSyncBus = createSubscribable<AuxiliarySyncState>();
  const commandBus = createSubscribable<AuxiliaryCommand>();
  const closedBus = createSubscribable<AuxiliaryClosedEvent>();
  const syncRequestBus = createSubscribable<string>();
  const updateStatusBus = createSubscribable<AppUpdateStatus>();
  let updateStatus: AppUpdateStatus = { state: 'idle' };

  const auxManager = new AuxiliaryWindowManager({
    createWindow: () => {
      let destroyed = false;
      const closedListeners: Array<() => void> = [];
      const fakeWin: AuxiliaryBrowserWindowLike = {
        isDestroyed: () => destroyed,
        show: () => {},
        focus: () => {},
        close: () => {
          if (destroyed) {
            return;
          }
          destroyed = true;
          for (const cb of closedListeners) {
            cb();
          }
        },
        on: (_event, listener) => {
          closedListeners.push(listener);
          return fakeWin;
        },
        webContents: {
          send: () => {},
        },
      };
      return fakeWin;
    },
    onAuxiliaryClosed: (ev) => closedBus.emit(ev),
  });

  return {
    loadWorkspace: (viewport) => service.load(viewport),
    saveWorkspace: (payload) => service.save(payload),
    resetWorkspace: (viewport) => service.reset(viewport),
    buildProject: (playerFiles, stageId, buildConfig) =>
      service.build(playerFiles, stageId, buildConfig),
    buildVerify: (playerFiles, stageId, cachedMainObjectBytes, buildConfig) =>
      service.buildVerify(playerFiles, stageId, cachedMainObjectBytes, buildConfig),
    openAuxiliaryWindow: async (target) => auxManager.openAuxiliaryWindow(target),
    closeAuxiliaryWindow: async (windowId) => auxManager.closeAuxiliaryWindow(windowId),
    closeAllAuxiliaryWindows: async () => auxManager.closeAll({ notifyClosed: true }),
    requestAuxiliarySync: (windowId) => syncRequestBus.emit(windowId),
    syncAuxiliaryState: (state) => stateSyncBus.emit(state),
    sendAuxiliaryCommand: (command) => commandBus.emit(command),
    onAuxiliaryStateSync: (listener) => stateSyncBus.subscribe(listener),
    onAuxiliaryCommand: (listener) => commandBus.subscribe(listener),
    onAuxiliaryClosed: (listener) => closedBus.subscribe(listener),
    onAuxiliarySyncRequested: (listener) => syncRequestBus.subscribe(listener),
    getAppVersion: async () => '2.0.0',
    quitApp: async () => {},
    showAppVersion: async () => {},
    getUpdateStatus: async () => updateStatus,
    checkForUpdates: async () => {
      updateStatus = { state: 'unsupported', reason: 'not-packaged', source: 'manual' };
      updateStatusBus.emit(updateStatus);
      return updateStatus;
    },
    quitAndInstallUpdate: async () => false,
    onUpdateStatus: (listener) => updateStatusBus.subscribe(listener),
  };
}

export function createWorkspaceService(storage: StorageBackend, toolchain?: ToolchainRunner) {
  const persistence = new WorkspacePersistence(storage);
  const buildEngine = new BuildEngine(toolchain ?? NOOP_TOOLCHAIN);
  const registry = new CurriculumRegistry();
  const makeCache: IncrementalBuildCache = { targets: {} };
  let activeVfs: WorkspaceVfs | null = null;
  let activeBuildConfig: BuildConfiguration | undefined;

  async function runStage4MakefileBuild(
    vfs: WorkspaceVfs,
    stageId: string | undefined,
    enforceStage31Rules: boolean,
  ): Promise<BuildResult> {
    const res = await buildEngine.buildFromMakefile(vfs, { cache: makeCache });
    if (enforceStage31Rules && res.ok && stageId && normalizeStageId(stageId) === '3-1') {
      const ruleFailure = buildEngine.verifyStage31IncrementalRules(vfs);
      if (ruleFailure) {
        return ruleFailure;
      }
    }
    return res;
  }

  return {
    async load(viewport: ViewportSize): Promise<WorkspaceSnapshotDto> {
      makeCache.targets = {};
      const loaded = await persistence.loadDocked({
        overlayFiles: SYSTEM_OVERLAY_FILES,
        starterFiles: STARTER_FILES,
        viewport,
        stageScenarioRevs: registry.getAllScenarioRevs(),
      });
      activeVfs = loaded.vfs;
      activeBuildConfig = loaded.buildConfig;
      return {
        hasSavedWorkspace: loaded.hasSavedWorkspace,
        playerFiles: activeVfs.getPlayerFiles(),
        layout: loaded.layout,
        stageProgress: loaded.stageProgress,
        milestoneSnapshots: loaded.milestoneSnapshots,
        buildConfig: activeBuildConfig,
      };
    },

    async save(payload: WorkspaceSavePayload): Promise<WorkspaceSnapshotDto> {
      if (!activeVfs) {
        activeVfs = new WorkspaceVfs({
          overlayFiles: SYSTEM_OVERLAY_FILES,
          playerFiles: payload.playerFiles,
        });
      }

      const incomingPaths = new Set(payload.playerFiles.map((f) => f.path));
      for (const existing of activeVfs.getPlayerFiles()) {
        if (!incomingPaths.has(existing.path)) {
          activeVfs.delete(existing.path);
        }
      }

      for (const file of payload.playerFiles) {
        const existing = activeVfs.read(file.path);
        if (!existing || existing.content !== file.content) {
          activeVfs.write(file.path, file.content);
        }
      }

      if (payload.buildConfig) {
        activeBuildConfig = payload.buildConfig;
      }

      await persistence.saveDocked({
        vfs: activeVfs,
        layout: payload.layout,
        stageProgress: payload.stageProgress,
        milestoneSnapshots: payload.milestoneSnapshots,
        buildConfig: activeBuildConfig,
      });

      return {
        hasSavedWorkspace: true,
        playerFiles: activeVfs.getPlayerFiles(),
        layout: payload.layout,
        stageProgress: payload.stageProgress,
        ...(payload.milestoneSnapshots ? { milestoneSnapshots: payload.milestoneSnapshots } : {}),
        ...(activeBuildConfig ? { buildConfig: activeBuildConfig } : {}),
      };
    },

    async reset(viewport: ViewportSize): Promise<WorkspaceSnapshotDto> {
      makeCache.targets = {};
      const resetState = await persistence.resetDocked({
        overlayFiles: SYSTEM_OVERLAY_FILES,
        starterFiles: STARTER_FILES,
        viewport,
      });
      activeVfs = resetState.vfs;
      activeBuildConfig = resetState.buildConfig;
      return {
        hasSavedWorkspace: resetState.hasSavedWorkspace,
        playerFiles: activeVfs.getPlayerFiles(),
        layout: resetState.layout,
        stageProgress: resetState.stageProgress,
        milestoneSnapshots: resetState.milestoneSnapshots,
        buildConfig: activeBuildConfig,
      };
    },

    async build(
      playerFiles: PlayerFileRecord[],
      stageId?: string,
      buildConfig?: BuildConfiguration,
    ): Promise<BuildResult> {
      const vfs = new WorkspaceVfs({
        overlayFiles: getSystemOverlayFilesForStage(stageId),
        playerFiles,
      });
      if (isBuildStage4Active(stageId)) {
        return runStage4MakefileBuild(vfs, stageId, false);
      }
      return buildEngine.build(vfs, buildConfig);
    },

    async buildVerify(
      playerFiles: PlayerFileRecord[],
      stageId: string,
      cachedMainObjectBytes?: Uint8Array,
      buildConfig?: BuildConfiguration,
    ): Promise<BuildResult> {
      const vfs = new WorkspaceVfs({
        overlayFiles: getSystemOverlayFilesForStage(stageId),
        playerFiles,
      });
      if (isBuildStage4Active(stageId)) {
        return runStage4MakefileBuild(vfs, stageId, true);
      }
      return buildEngine.buildVerify(vfs, stageId, cachedMainObjectBytes, buildConfig);
    },
  };
}
