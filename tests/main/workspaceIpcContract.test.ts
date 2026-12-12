import { describe, expect, it, vi } from 'vitest';
import type { ToolchainRunner } from '../../src/core/build/BuildEngine';
import { InMemoryStorage } from '../../src/core/persistence/StorageBackend';
import { IPC_CHANNELS, type WorkspaceBridgeApi } from '../../src/main/ipcContract';
import { registerWorkspaceIpcHandlers, type IpcMainLike } from '../../src/main/ipcHandlers';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';

type BridgeMethodInvokers = Record<
  keyof WorkspaceBridgeApi,
  (api: Required<WorkspaceBridgeApi>) => unknown
>;

const BRIDGE_METHOD_INVOKERS: BridgeMethodInvokers = {
  loadWorkspace: (api) => api.loadWorkspace({ width: 1280, height: 720 }),
  saveWorkspace: (api) =>
    api.saveWorkspace({
      playerFiles: [],
      layout: {} as never,
      stageProgress: {},
    }),
  resetWorkspace: (api) => api.resetWorkspace({ width: 1280, height: 720 }),
  listSaves: (api) => api.listSaves(),
  createSave: (api) => api.createSave({ name: 'Test Save' }),
  loadSave: (api) => api.loadSave('save-1', { width: 1280, height: 720 }),
  renameSave: (api) => api.renameSave('save-1', 'Renamed'),
  duplicateSave: (api) => api.duplicateSave('save-1', 'Copy'),
  deleteSave: (api) => api.deleteSave('save-1'),
  exportSaveZip: (api) => api.exportSaveZip('save-1'),
  importSaveZip: (api) =>
    api.importSaveZip({ zipBytes: new Uint8Array(), mode: 'new' }),
  buildProject: (api) => api.buildProject([], 'stage-1'),
  buildVerify: (api) => api.buildVerify([], 'stage-1'),
  onBuildVerifyProgress: (api) => api.onBuildVerifyProgress(() => {})(),
  openAuxiliaryWindow: (api) => api.openAuxiliaryWindow({ kind: 'scope' }),
  closeAuxiliaryWindow: (api) => api.closeAuxiliaryWindow('win-1'),
  closeAllAuxiliaryWindows: (api) => api.closeAllAuxiliaryWindows(),
  requestAuxiliarySync: (api) => api.requestAuxiliarySync('win-1'),
  syncAuxiliaryState: (api) => api.syncAuxiliaryState({} as never),
  sendAuxiliaryCommand: (api) =>
    api.sendAuxiliaryCommand({ type: 'select-snapshot-cycle', cycle: null }),
  onAuxiliaryStateSync: (api) => api.onAuxiliaryStateSync(() => {})(),
  onAuxiliaryCommand: (api) => api.onAuxiliaryCommand(() => {})(),
  onAuxiliaryClosed: (api) => api.onAuxiliaryClosed(() => {})(),
  onAuxiliarySyncRequested: (api) => api.onAuxiliarySyncRequested(() => {})(),
  getAppVersion: (api) => api.getAppVersion(),
  quitApp: (api) => api.quitApp(),
  showAppVersion: (api) => api.showAppVersion(),
  getUpdateStatus: (api) => api.getUpdateStatus(),
  checkForUpdates: (api) => api.checkForUpdates(),
  quitAndInstallUpdate: (api) => api.quitAndInstallUpdate(),
  onUpdateStatus: (api) => api.onUpdateStatus(() => {})(),
};

const MAIN_TO_RENDERER_EVENT_CHANNELS = new Set<string>([
  IPC_CHANNELS.BUILD_VERIFY_PROGRESS_EVENT,
  IPC_CHANNELS.AUX_CLOSED_EVENT,
  IPC_CHANNELS.AUX_SYNC_REQUESTED_EVENT,
  IPC_CHANNELS.UPDATE_STATUS_EVENT,
]);

describe('Workspace IPC Contract Parity', () => {
  it('maintains 1:1 parity across IPC_CHANNELS, preload bridge, and ipcHandlers', async () => {
    vi.resetModules();

    const exposedApis = new Map<string, Record<string, (...args: unknown[]) => unknown>>();
    const invokeChannels = new Set<string>();
    const sendChannels = new Set<string>();
    const onChannels = new Set<string>();
    const removedChannels = new Set<string>();

    vi.doMock('electron', () => ({
      contextBridge: {
        exposeInMainWorld: vi.fn((key: string, api: Record<string, (...args: unknown[]) => unknown>) => {
          exposedApis.set(key, api);
        }),
      },
      ipcRenderer: {
        invoke: vi.fn(async (channel: string) => {
          invokeChannels.add(channel);
          return undefined;
        }),
        send: vi.fn((channel: string) => {
          sendChannels.add(channel);
        }),
        on: vi.fn((channel: string) => {
          onChannels.add(channel);
        }),
        removeListener: vi.fn((channel: string) => {
          removedChannels.add(channel);
        }),
      },
    }));

    try {
      await import('../../src/main/preload');
      const preloadApi = exposedApis.get('chargeCraftApi');
      expect(preloadApi).toBeDefined();

      const expectedMethods = Object.keys(BRIDGE_METHOD_INVOKERS).sort();
      expect(Object.keys(preloadApi!).sort()).toEqual(expectedMethods);

      for (const invokeMethod of Object.values(BRIDGE_METHOD_INVOKERS)) {
        await invokeMethod(preloadApi as unknown as Required<WorkspaceBridgeApi>);
      }

      const handleChannels = new Set<string>();
      const mainOnChannels = new Set<string>();
      const ipcMain: IpcMainLike = {
        handle: vi.fn((channel: string) => {
          handleChannels.add(channel);
        }),
        on: vi.fn((channel: string) => {
          mainOnChannels.add(channel);
        }),
      };

      registerWorkspaceIpcHandlers(new InMemoryStorage(), { ipcMain });

      expect([...invokeChannels].sort()).toEqual([...handleChannels].sort());
      expect([...sendChannels].sort()).toEqual([...mainOnChannels].sort());
      expect([...removedChannels].sort()).toEqual([...onChannels].sort());

      const expectedOnChannels = new Set([
        ...mainOnChannels,
        ...MAIN_TO_RENDERER_EVENT_CHANNELS,
      ]);
      // AUX_REQUEST_SYNC is renderer -> main only, not subscribed by renderer.
      expectedOnChannels.delete(IPC_CHANNELS.AUX_REQUEST_SYNC);
      expect([...onChannels].sort()).toEqual([...expectedOnChannels].sort());

      const allContractChannels = Object.values(IPC_CHANNELS);
      expect(new Set(allContractChannels).size).toBe(allContractChannels.length);

      const allPreloadChannels = new Set([
        ...invokeChannels,
        ...sendChannels,
        ...onChannels,
      ]);
      expect([...allPreloadChannels].sort()).toEqual([...allContractChannels].sort());
    } finally {
      vi.doUnmock('electron');
    }
  });
});

describe('createInMemoryWorkspaceBridge', () => {
  it('exposes every method defined in WorkspaceBridgeApi', () => {
    const bridge = createInMemoryWorkspaceBridge();
    expect(Object.keys(bridge).sort()).toEqual(Object.keys(BRIDGE_METHOD_INVOKERS).sort());
  });

  it('supports { storage, toolchain, overrides } options while preserving single-arg toolchain compatibility', async () => {
    const storage = new InMemoryStorage();
    const executePlan = vi.fn(async () => ({
      ok: false,
      failedStage: 'compile' as const,
      rawLog: 'custom-toolchain-invoked',
    }));
    const toolchain: ToolchainRunner = { executePlan };
    const saveSpy = vi.fn(async () => {
      throw new Error('save override triggered');
    });

    const configuredBridge = createInMemoryWorkspaceBridge({
      storage,
      toolchain,
      overrides: {
        saveWorkspace: saveSpy,
        loadSave: undefined,
      },
    });

    const loaded = await configuredBridge.loadWorkspace({ width: 1280, height: 720 });
    expect(loaded.playerFiles.length).toBeGreaterThan(0);
    await configuredBridge.createSave!({ name: 'Injected Save' });
    const indexJson = await storage.readText('saves/index.json');
    expect(indexJson).not.toBeNull();
    expect(indexJson).toContain('Injected Save');
    expect(typeof configuredBridge.loadSave).toBe('function');

    const buildResult = await configuredBridge.buildProject(loaded.playerFiles);
    expect(buildResult.ok).toBe(false);
    expect(executePlan).toHaveBeenCalledTimes(1);

    await expect(
      configuredBridge.saveWorkspace({
        playerFiles: loaded.playerFiles,
        layout: loaded.layout,
        stageProgress: loaded.stageProgress,
      }),
    ).rejects.toThrow('save override triggered');
    expect(saveSpy).toHaveBeenCalledTimes(1);

    const legacyBridge = createInMemoryWorkspaceBridge(toolchain);
    const legacyLoaded = await legacyBridge.loadWorkspace({ width: 1280, height: 720 });
    await legacyBridge.buildProject(legacyLoaded.playerFiles);
    expect(executePlan).toHaveBeenCalledTimes(2);
  });
});
