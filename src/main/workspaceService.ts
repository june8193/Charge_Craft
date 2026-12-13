import { type BuildConfiguration } from '../core/build/BuildConfig';
import {
  BuildEngine,
  type BuildResult,
  type EngineBuildVerifyOptions,
  type ToolchainRunner,
  type VerifyBuildProgressPhase,
} from '../core/build/BuildEngine';
import type { IncrementalBuildCache } from '../core/build/MakeSubsetRunner';
import { CurriculumRegistry, getStagePolicy } from '../core/curriculum/CurriculumRegistry';
import {
  SaveDirectoryStore,
  type ListSavesResult,
  type SaveSummary,
} from '../core/persistence/SaveDirectoryStore';
import {
  DEFAULT_FALLBACK_VIEWPORT,
  DEFAULT_SAVE_ID,
  DEFAULT_SAVE_NAME,
} from '../core/persistence/SaveSchema';
import {
  normalizeBuildConfiguration,
} from '../core/build/BuildConfig';
import {
  createInitialDockedLayout,
  migrateLegacyLayoutToDocked,
  type ViewportSize,
} from '../core/persistence/DockedWorkbenchLayout';
import { createSeededWorkspaceVfs } from '../core/persistence/SaveSchema';
import {
  InMemoryStorage,
  type StorageBackend,
} from '../core/persistence/StorageBackend';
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
  CreateSavePayload,
  ExportSaveZipResult,
  ImportSaveZipPayload,
  VerifyBuildProgressEvent,
  WorkspaceBridgeApi,
  WorkspaceSavePayload,
  WorkspaceSnapshotDto,
} from './ipcContract';

const NOOP_TOOLCHAIN: ToolchainRunner = {
  async executePlan() {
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

export interface InMemoryWorkspaceBridgeOptions {
  storage?: StorageBackend;
  toolchain?: ToolchainRunner;
  overrides?: Partial<WorkspaceBridgeApi>;
}

function isToolchainRunner(
  value: ToolchainRunner | InMemoryWorkspaceBridgeOptions,
): value is ToolchainRunner {
  return 'executePlan' in value && typeof value.executePlan === 'function';
}

function applyBridgeOverrides(
  base: WorkspaceBridgeApi,
  overrides?: Partial<WorkspaceBridgeApi>,
): WorkspaceBridgeApi {
  if (!overrides) {
    return base;
  }
  const merged = { ...base } as Record<string, unknown>;
  for (const [key, value] of Object.entries(overrides)) {
    if (value !== undefined) {
      merged[key] = value;
    }
  }
  return merged as unknown as WorkspaceBridgeApi;
}

/**
 * Creates an in-memory WorkspaceBridgeApi adapter for renderer and contract tests.
 * Accepts either a legacy ToolchainRunner argument or a configuration object.
 */
export type WorkspaceServiceBuildVerifyOptions = EngineBuildVerifyOptions & {
  overlayStageId?: string;
};

export function buildEngineVerifyOptions(
  onProgress?: (phase: VerifyBuildProgressPhase) => void,
  overlayStageId?: string,
): WorkspaceServiceBuildVerifyOptions | undefined {
  if (!onProgress && !overlayStageId) {
    return undefined;
  }
  return {
    ...(onProgress ? { onProgress } : {}),
    ...(overlayStageId ? { overlayStageId } : {}),
  };
}

export function createInMemoryWorkspaceBridge(
  toolchainOrOptions?: ToolchainRunner | InMemoryWorkspaceBridgeOptions,
): WorkspaceBridgeApi {
  const options: InMemoryWorkspaceBridgeOptions =
    toolchainOrOptions === undefined
      ? {}
      : isToolchainRunner(toolchainOrOptions)
        ? { toolchain: toolchainOrOptions }
        : toolchainOrOptions;

  const service = createWorkspaceService(
    options.storage ?? new InMemoryStorage(),
    options.toolchain,
  );
  const stateSyncBus = createSubscribable<AuxiliarySyncState>();
  const commandBus = createSubscribable<AuxiliaryCommand>();
  const closedBus = createSubscribable<AuxiliaryClosedEvent>();
  const syncRequestBus = createSubscribable<string>();
  const buildVerifyProgressBus = createSubscribable<VerifyBuildProgressEvent>();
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

  const baseBridge: WorkspaceBridgeApi = {
    loadWorkspace: (viewport) => service.load(viewport),
    saveWorkspace: (payload) => service.save(payload),
    resetWorkspace: (viewport) => service.reset(viewport),
    listSaves: () => service.listSaves(),
    createSave: (payload) => service.createSave(payload),
    loadSave: (saveId, viewport) => service.loadSave(saveId, viewport),
    renameSave: (saveId, newName) => service.renameSave(saveId, newName),
    duplicateSave: (saveId, newName) => service.duplicateSave(saveId, newName),
    deleteSave: (saveId) => service.deleteSave(saveId),
    exportSaveZip: (saveId) => service.exportSaveZip(saveId),
    importSaveZip: (payload) => service.importSaveZip(payload),
    buildProject: (playerFiles, stageId, buildConfig) =>
      service.build(playerFiles, stageId, buildConfig),
    buildVerify: (playerFiles, stageId, buildConfig, options) => {
      const verifyRunId = options?.verifyRunId;
      const onProgress = verifyRunId
        ? (phase: VerifyBuildProgressEvent['phase']) =>
            buildVerifyProgressBus.emit({ verifyRunId, stageId, phase })
        : undefined;
      return service.buildVerify(
        playerFiles,
        stageId,
        buildConfig,
        buildEngineVerifyOptions(onProgress, options?.overlayStageId),
      );
    },
    onBuildVerifyProgress: (listener) => buildVerifyProgressBus.subscribe(listener),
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
  return applyBridgeOverrides(baseBridge, options.overrides);
}

export function createWorkspaceService(storage: StorageBackend, toolchain?: ToolchainRunner) {
  const saveStore = new SaveDirectoryStore(storage);
  const buildEngine = new BuildEngine(toolchain ?? NOOP_TOOLCHAIN);
  const registry = new CurriculumRegistry();
  const makeCache: IncrementalBuildCache = { targets: {} };
  let activeVfs: WorkspaceVfs | null = null;
  let activeBuildConfig: BuildConfiguration | undefined;
  let activeSaveId: string | null = null;
  let activeSaveName: string | undefined;
  let persistenceQueue: Promise<unknown> = Promise.resolve();

  function enqueueOp<T>(op: () => Promise<T>): Promise<T> {
    const next = persistenceQueue.then(op, op);
    persistenceQueue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }


    function createStarterVfs(): WorkspaceVfs {
    return createSeededWorkspaceVfs(SYSTEM_OVERLAY_FILES, STARTER_FILES);
  }

  interface WorkspaceStateFields {
    vfs: WorkspaceVfs;
    layout: WorkspaceSnapshotDto['layout'];
    stageProgress: WorkspaceSnapshotDto['stageProgress'];
    milestoneSnapshots?: WorkspaceSnapshotDto['milestoneSnapshots'];
    buildConfig?: BuildConfiguration;
    saveId?: string | null;
    saveName?: string;
  }

  function toSnapshotDto(
    hasSavedWorkspace: boolean,
    fields: WorkspaceStateFields,
  ): WorkspaceSnapshotDto {
    return {
      hasSavedWorkspace,
      ...(fields.saveId ? { activeSaveId: fields.saveId } : {}),
      ...(fields.saveName !== undefined ? { activeSaveName: fields.saveName } : {}),
      playerFiles: fields.vfs.getPlayerFiles(),
      layout: fields.layout,
      stageProgress: fields.stageProgress,
      ...(fields.milestoneSnapshots ? { milestoneSnapshots: fields.milestoneSnapshots } : {}),
      ...(fields.buildConfig ? { buildConfig: fields.buildConfig } : {}),
    };
  }

  function findActiveOkSave(listed: ListSavesResult): SaveSummary | undefined {
    return listed.lastActiveSaveId
      ? listed.saves.find((s) => s.id === listed.lastActiveSaveId && s.status === 'ok')
      : undefined;
  }

  function activateSaveState(
    fields: WorkspaceStateFields & { saveId: string; saveName: string },
    clearCache = true,
  ): WorkspaceSnapshotDto {
    if (clearCache) {
      makeCache.targets = {};
    }
    activeSaveId = fields.saveId;
    activeSaveName = fields.saveName;
    activeVfs = fields.vfs;
    activeBuildConfig = fields.buildConfig;
    return toSnapshotDto(true, fields);
  }

  async function loadSaveInternal(
    saveId: string,
    viewport?: ViewportSize,
  ): Promise<WorkspaceSnapshotDto> {
    const loaded = await saveStore.loadSave(saveId, {
      overlayFiles: SYSTEM_OVERLAY_FILES,
      starterFiles: STARTER_FILES,
      viewport: viewport ?? DEFAULT_FALLBACK_VIEWPORT,
      stageScenarioRevs: registry.getAllScenarioRevs(),
      setActive: true,
    });
    return activateSaveState({
      saveId: loaded.manifest.id,
      saveName: loaded.manifest.name,
      vfs: loaded.vfs,
      buildConfig: loaded.buildConfig,
      layout: loaded.layout,
      stageProgress: loaded.stageProgress,
      milestoneSnapshots: loaded.milestoneSnapshots,
    });
  }

  return {
    async listSaves(): Promise<ListSavesResult> {
      return enqueueOp(() =>
        saveStore.listSaves({
          stageScenarioRevs: registry.getAllScenarioRevs(),
        }),
      );
    },

    async createSave(payload?: CreateSavePayload): Promise<WorkspaceSnapshotDto> {
      return enqueueOp(async () => {
        const created = await saveStore.createSave({
          name: payload?.name,
          viewport: payload?.viewport ?? DEFAULT_FALLBACK_VIEWPORT,
          overlayFiles: SYSTEM_OVERLAY_FILES,
          starterFiles: STARTER_FILES,
        });
        return activateSaveState({
          saveId: created.manifest.id,
          saveName: created.manifest.name,
          vfs: created.vfs,
          buildConfig: created.buildConfig,
          layout: created.layout,
          stageProgress: created.stageProgress,
          milestoneSnapshots: created.milestoneSnapshots,
        });
      });
    },

    async loadSave(saveId: string, viewport?: ViewportSize): Promise<WorkspaceSnapshotDto> {
      return enqueueOp(() => loadSaveInternal(saveId, viewport));
    },

    async renameSave(saveId: string, newName: string): Promise<SaveSummary> {
      return enqueueOp(async () => {
        const summary = await saveStore.renameSave(saveId, newName);
        if (activeSaveId === saveId) {
          activeSaveName = summary.name;
        }
        return summary;
      });
    },

    async duplicateSave(saveId: string, newName?: string): Promise<SaveSummary> {
      return enqueueOp(() => saveStore.duplicateSave(saveId, newName));
    },

    async deleteSave(saveId: string): Promise<ListSavesResult> {
      return enqueueOp(async () => {
        const listed = await saveStore.deleteSave(saveId);
        if (activeSaveId === saveId) {
          activeSaveId = null;
          activeSaveName = undefined;
          activeVfs = null;
          activeBuildConfig = undefined;
          makeCache.targets = {};
        }
        return listed;
      });
    },

    async exportSaveZip(saveId?: string): Promise<ExportSaveZipResult> {
      return enqueueOp(async () => {
        let targetId = saveId ?? activeSaveId;
        if (!targetId) {
          const listed = await saveStore.listSaves({
            stageScenarioRevs: registry.getAllScenarioRevs(),
          });
          targetId = findActiveOkSave(listed)?.id ?? listed.saves.find((s) => s.status === 'ok')?.id ?? null;
        }
        if (!targetId) {
          throw new Error('No save available to export');
        }
        return saveStore.exportSaveZip(targetId, {
          defaultViewport: DEFAULT_FALLBACK_VIEWPORT,
          stageScenarioRevs: registry.getAllScenarioRevs(),
        });
      });
    },

    async importSaveZip(payload: ImportSaveZipPayload): Promise<WorkspaceSnapshotDto> {
      return enqueueOp(async () => {
        const viewport = payload.viewport ?? DEFAULT_FALLBACK_VIEWPORT;
        const targetSaveId =
          payload.mode === 'overwrite' ? (payload.targetSaveId ?? activeSaveId ?? DEFAULT_SAVE_ID) : undefined;
        const mode = payload.mode === 'overwrite' && targetSaveId ? 'overwrite' : 'new';

        const loaded = await saveStore.importSaveZip(payload.zipBytes, {
          mode,
          targetSaveId,
          saveName: payload.saveName,
          viewport,
          overlayFiles: SYSTEM_OVERLAY_FILES,
          starterFiles: STARTER_FILES,
          stageScenarioRevs: registry.getAllScenarioRevs(),
          setActive: true,
        });

        return activateSaveState({
          saveId: loaded.manifest.id,
          saveName: loaded.manifest.name,
          vfs: loaded.vfs,
          buildConfig: loaded.buildConfig,
          layout: loaded.layout,
          stageProgress: loaded.stageProgress,
          milestoneSnapshots: loaded.milestoneSnapshots,
        });
      });
    },

    async load(viewport: ViewportSize): Promise<WorkspaceSnapshotDto> {
      return enqueueOp(async () => {
        makeCache.targets = {};
        const listed = await saveStore.listSaves({
          defaultViewport: viewport,
          stageScenarioRevs: registry.getAllScenarioRevs(),
        });
        const lastActive = findActiveOkSave(listed);
        const target = lastActive ?? listed.saves.find((s) => s.status === 'ok');

        if (target) {
          return loadSaveInternal(target.id, viewport);
        }

        activeSaveId = null;
        activeSaveName = undefined;
        activeVfs = createStarterVfs();
        activeBuildConfig = normalizeBuildConfiguration(undefined, activeVfs.getPlayerFiles());
        return toSnapshotDto(false, {
          vfs: activeVfs,
          layout: migrateLegacyLayoutToDocked(undefined, viewport),
          stageProgress: {},
          milestoneSnapshots: {},
          buildConfig: activeBuildConfig,
        });
      });
    },

    async save(payload: WorkspaceSavePayload): Promise<WorkspaceSnapshotDto> {
      return enqueueOp(async () => {
        activeVfs = new WorkspaceVfs({
          overlayFiles: SYSTEM_OVERLAY_FILES,
          playerFiles: payload.playerFiles,
        });

        if (payload.buildConfig) {
          activeBuildConfig = payload.buildConfig;
        }

        let targetSaveId = activeSaveId;
        let targetSaveName = activeSaveName;
        if (!targetSaveId) {
          const listed = await saveStore.listSaves({
            stageScenarioRevs: registry.getAllScenarioRevs(),
          });
          const existingActive = findActiveOkSave(listed);
          if (existingActive) {
            targetSaveId = existingActive.id;
            targetSaveName = existingActive.name;
          } else {
            targetSaveId = payload.activeSaveId ?? DEFAULT_SAVE_ID;
            targetSaveName = payload.activeSaveName ?? DEFAULT_SAVE_NAME;
          }
        }

        const manifest = await saveStore.saveSave(targetSaveId, {
          name: targetSaveName ?? DEFAULT_SAVE_NAME,
          activeStageId: payload.layout.activeStageId,
          vfs: activeVfs,
          layout: payload.layout,
          stageProgress: payload.stageProgress,
          milestoneSnapshots: payload.milestoneSnapshots,
          buildConfig: activeBuildConfig,
        });
        activeSaveId = manifest.id;
        activeSaveName = manifest.name;

        return toSnapshotDto(true, {
          saveId: activeSaveId,
          saveName: activeSaveName,
          vfs: activeVfs,
          layout: payload.layout,
          stageProgress: payload.stageProgress,
          milestoneSnapshots: payload.milestoneSnapshots,
          buildConfig: activeBuildConfig,
        });
      });
    },

    async reset(viewport: ViewportSize): Promise<WorkspaceSnapshotDto> {
      return enqueueOp(async () => {
        const vfs = createStarterVfs();
        const buildConfig = normalizeBuildConfiguration(undefined, vfs.getPlayerFiles());
        const layout = createInitialDockedLayout(viewport);
        const targetSaveId = activeSaveId ?? DEFAULT_SAVE_ID;
        const targetSaveName = activeSaveName ?? DEFAULT_SAVE_NAME;

        const manifest = await saveStore.saveSave(targetSaveId, {
          name: targetSaveName,
          activeStageId: layout.activeStageId,
          vfs,
          layout,
          stageProgress: {},
          milestoneSnapshots: {},
          buildConfig,
        });

        return activateSaveState({
          saveId: manifest.id,
          saveName: manifest.name,
          vfs,
          buildConfig,
          layout,
          stageProgress: {},
          milestoneSnapshots: {},
        });
      });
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
      if (getStagePolicy(stageId).buildMode === 'makefile_ssot') {
        return buildEngine.buildFromMakefile(vfs, { cache: makeCache });
      }
      return buildEngine.build(vfs, buildConfig);
    },

    async buildVerify(
      playerFiles: PlayerFileRecord[],
      stageId: string,
      buildConfig?: BuildConfiguration,
      options?: WorkspaceServiceBuildVerifyOptions,
    ): Promise<BuildResult> {
      const vfs = new WorkspaceVfs({
        overlayFiles: getSystemOverlayFilesForStage(options?.overlayStageId ?? stageId),
        playerFiles,
      });
      return buildEngine.buildVerify(vfs, stageId, buildConfig, {
        cache: makeCache,
        ...(options?.onProgress ? { onProgress: options.onProgress } : {}),
      });
    },
  };
}
