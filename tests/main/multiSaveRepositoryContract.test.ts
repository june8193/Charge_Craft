import { describe, expect, it, vi } from 'vitest';
import type { ToolchainRunner } from '../../src/core/build/BuildEngine';
import {
  SaveDirectoryStore,
  SaveQuarantineError,
} from '../../src/core/persistence/SaveDirectoryStore';
import { createDefaultDockedWorkbenchLayout } from '../../src/core/persistence/DockedWorkbenchLayout';
import { InMemoryStorage } from '../../src/core/persistence/StorageBackend';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { IPC_CHANNELS } from '../../src/main/ipcContract';
import { registerWorkspaceIpcHandlers, type IpcMainLike } from '../../src/main/ipcHandlers';
import {
  createInMemoryWorkspaceBridge,
  createWorkspaceService,
} from '../../src/main/workspaceService';

const VIEWPORT = { width: 1280, height: 720 };

function createMinimalElfBytes(): Uint8Array {
  const buf = new Uint8Array(52);
  const view = new DataView(buf.buffer);
  buf[0] = 0x7f;
  buf[1] = 0x45; // E
  buf[2] = 0x4c; // L
  buf[3] = 0x46; // F
  buf[4] = 1; // EI_CLASS = ELFCLASS32
  buf[5] = 1; // EI_DATA = ELFDATA2LSB
  buf[6] = 1; // EI_VERSION = EV_CURRENT
  view.setUint16(16, 2, true); // e_type = ET_EXEC
  view.setUint16(18, 0xf3, true); // e_machine = EM_RISCV
  view.setUint32(20, 1, true); // e_version = 1
  view.setUint16(40, 52, true); // e_ehsize = 52
  return buf;
}

describe('Multi-Save Repository & IPC Bridge Contract', () => {
  it('lists ok save summaries with active flag while isolating future_version and corrupt saves', async () => {
    const storage = new InMemoryStorage();
    const store = new SaveDirectoryStore(storage);

    const vfs1 = new WorkspaceVfs({
      playerFiles: [{ path: 'src/main.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 1 }],
    });
    await store.saveSave('save-alpha', {
      name: 'Alpha Campaign',
      activeStageId: '1-3',
      updatedAt: '2026-12-01T10:00:00.000Z',
      vfs: vfs1,
      layout: { ...createDefaultDockedWorkbenchLayout(VIEWPORT), activeStageId: '1-3' },
      stageProgress: {
        '0-1': { status: 'cleared' },
        '1-1': { status: 'cleared' },
        '1-2': { status: 'needs_reverify' },
      },
      milestoneSnapshots: {
        'ch1-cert': {
          certId: 'ch1-cert',
          capturedAt: '2026-12-01T09:00:00.000Z',
          files: [{ path: 'src/main.c', content: '// cert', mtimeSeq: 1 }],
        },
      },
    });

    await storage.writeTextAtomic(
      'saves/save-future/save.json',
      JSON.stringify({
        schemaVersion: 99,
        id: 'save-future',
        name: 'Future Save',
      }),
    );
    await storage.writeTextAtomic('saves/save-corrupt/save.json', '{not-valid-json');

    const service = createWorkspaceService(storage);
    const listed = await service.listSaves();

    expect(listed.lastActiveSaveId).toBe('save-alpha');
    expect(listed.saves).toHaveLength(3);

    const alpha = listed.saves.find((s) => s.id === 'save-alpha');
    const future = listed.saves.find((s) => s.id === 'save-future');
    const corrupt = listed.saves.find((s) => s.id === 'save-corrupt');

    expect(alpha).toMatchObject({
      id: 'save-alpha',
      name: 'Alpha Campaign',
      status: 'ok',
      activeStageId: '1-3',
      clearedCount: 2,
      latestCertId: 'ch1-cert',
      updatedAt: '2026-12-01T10:00:00.000Z',
      isActive: true,
    });
    expect(future).toMatchObject({
      id: 'save-future',
      name: 'Future Save',
      status: 'future_version',
      schemaVersion: 99,
      isActive: false,
    });
    expect(future?.error).toBeTruthy();

    expect(corrupt).toMatchObject({
      id: 'save-corrupt',
      status: 'corrupt',
      isActive: false,
    });
    expect(corrupt?.error).toBeTruthy();
  });

  it('creates a new save with Stage 0-1 starter files, empty progress/snapshots, default docked layout, and updates lastActiveSaveId', async () => {
    const storage = new InMemoryStorage();
    const service = createWorkspaceService(storage);

    const created1 = await service.createSave({ name: '실험용 캠페인', viewport: VIEWPORT });
    expect(created1.hasSavedWorkspace).toBe(true);
    expect(created1.activeSaveId).toBeTruthy();
    expect(created1.activeSaveName).toBe('실험용 캠페인');
    expect(created1.layout.activeStageId).toBe('0-1');
    expect(created1.layout.activeMode).toBe('tech_tree');
    expect(created1.layout.leftSidebar.view).toBe('briefing');
    expect(created1.layout.leftSidebar.isOpen).toBe(true);
    expect(created1.stageProgress).toEqual({});
    expect(created1.milestoneSnapshots).toEqual({});
    expect(created1.playerFiles.some((f) => f.path === 'src/main.c')).toBe(true);

    // Creating a second save with default name does not overwrite the first and updates lastActiveSaveId
    const created2 = await service.createSave({ viewport: VIEWPORT });
    expect(created2.activeSaveId).toBeTruthy();
    expect(created2.activeSaveId).not.toBe(created1.activeSaveId);
    expect(created2.activeSaveName).toBeTruthy();

    const listed = await service.listSaves();
    expect(listed.lastActiveSaveId).toBe(created2.activeSaveId);
    expect(listed.saves).toHaveLength(2);
    expect(listed.saves.find((s) => s.id === created1.activeSaveId)?.isActive).toBe(false);
    expect(listed.saves.find((s) => s.id === created2.activeSaveId)?.isActive).toBe(true);
  });

  it('loads a specific save, isolates VFS and IncrementalBuildCache on switch, and rejects quarantined saves', async () => {
    const storage = new InMemoryStorage();
    const store = new SaveDirectoryStore(storage);

    const makefile = [
      'CC = clang',
      'CFLAGS = -Wall',
      'OBJS = build/main.o',
      '',
      'all: build/firmware.elf',
      '',
      'build/main.o: src/main.c',
      '\t$(CC) $(CFLAGS) -c src/main.c -o build/main.o',
      '',
      'build/firmware.elf: $(OBJS)',
      '\t$(CC) $(OBJS) -o build/firmware.elf',
      '',
    ].join('\n');

    await store.saveSave('save-a', {
      name: 'Save A',
      activeStageId: '3-1',
      vfs: new WorkspaceVfs({
        playerFiles: [
          { path: 'Makefile', content: makefile, mtimeSeq: 1 },
          { path: 'src/main.c', content: 'int main(void) { return 1; }\n', mtimeSeq: 1 },
          { path: 'src/only_a.c', content: 'int only_a = 1;\n', mtimeSeq: 1 },
        ],
      }),
      layout: { ...createDefaultDockedWorkbenchLayout(VIEWPORT), activeStageId: '3-1' },
      stageProgress: { '0-1': { status: 'cleared' } },
      milestoneSnapshots: {
        'ch1-cert': {
          certId: 'ch1-cert',
          capturedAt: '2026-12-01T09:00:00.000Z',
          files: [{ path: 'src/main.c', content: '// cert A', mtimeSeq: 1 }],
        },
      },
    });

    await store.saveSave('save-b', {
      name: 'Save B',
      activeStageId: '3-1',
      vfs: new WorkspaceVfs({
        playerFiles: [
          { path: 'Makefile', content: makefile, mtimeSeq: 1 },
          { path: 'src/main.c', content: 'int main(void) { return 2; }\n', mtimeSeq: 1 },
        ],
      }),
      layout: { ...createDefaultDockedWorkbenchLayout(VIEWPORT), activeStageId: '3-1' },
      stageProgress: {},
    });

    await storage.writeTextAtomic(
      'saves/save-future/save.json',
      JSON.stringify({ schemaVersion: 99, id: 'save-future', name: 'Future' }),
    );
    await storage.writeTextAtomic('saves/save-corrupt/save.json', '{broken');

    const executePlan = vi.fn(async () => ({
      ok: true,
      elfBytes: createMinimalElfBytes(),
      objectsByPath: {
        'build/main.o': createMinimalElfBytes(),
      },
      rawLog: 'ok',
    }));
    const toolchain: ToolchainRunner = {
      executePlan,
    };

    const service = createWorkspaceService(storage, toolchain);

    // Load Save A and build twice: second build should hit IncrementalBuildCache
    const loadedA = await service.loadSave('save-a', VIEWPORT);
    expect(loadedA.activeSaveId).toBe('save-a');
    expect(loadedA.playerFiles.some((f) => f.path === 'src/only_a.c')).toBe(true);
    expect(loadedA.milestoneSnapshots?.['ch1-cert']?.certId).toBe('ch1-cert');

    await service.build(loadedA.playerFiles, '3-1');
    expect(executePlan).toHaveBeenCalledTimes(1);

    await service.build(loadedA.playerFiles, '3-1');
    // Still 1 because IncrementalBuildCache hit for Save A
    expect(executePlan).toHaveBeenCalledTimes(1);

    // Switch to Save B: cache must be cleared so Save B compiles fresh (not reusing Save A's cache)
    const loadedB = await service.loadSave('save-b', VIEWPORT);
    expect(loadedB.activeSaveId).toBe('save-b');
    expect(loadedB.playerFiles.some((f) => f.path === 'src/only_a.c')).toBe(false);
    expect(loadedB.milestoneSnapshots).toEqual({});

    await service.build(loadedB.playerFiles, '3-1');
    expect(executePlan).toHaveBeenCalledTimes(2);

    // Quarantined saves must be rejected without changing active save
    await expect(service.loadSave('save-future', VIEWPORT)).rejects.toThrow(SaveQuarantineError);
    await expect(service.loadSave('save-corrupt', VIEWPORT)).rejects.toThrow(SaveQuarantineError);

    const listed = await service.listSaves();
    expect(listed.lastActiveSaveId).toBe('save-b');
  });

  it('renames, duplicates (including files, snapshots, circuits), and deletes saves while keeping index.json consistent', async () => {
    const storage = new InMemoryStorage();
    const store = new SaveDirectoryStore(storage);

    await store.saveSave('save-1', {
      name: 'Original Save',
      activeStageId: '2-1',
      updatedAt: '2026-12-01T10:00:00.000Z',
      vfs: new WorkspaceVfs({
        playerFiles: [{ path: 'src/main.c', content: '// original code', mtimeSeq: 1 }],
      }),
      layout: { ...createDefaultDockedWorkbenchLayout(VIEWPORT), activeStageId: '2-1' },
      stageProgress: { '0-1': { status: 'cleared' }, '1-1': { status: 'cleared' } },
      milestoneSnapshots: {
        'ch1-cert': {
          certId: 'ch1-cert',
          capturedAt: '2026-12-01T09:00:00.000Z',
          files: [{ path: 'src/main.c', content: '// cert1', mtimeSeq: 1 }],
        },
      },
      circuitFiles: {
        'board.json': '{"nodes":[]}',
      },
      hardware: {
        schemaVersion: 1,
        boardCircuitPath: 'circuits/board.json',
      },
    });

    await store.saveSave('save-2', {
      name: 'Second Save',
      activeStageId: '1-1',
      updatedAt: '2026-12-02T10:00:00.000Z',
      vfs: new WorkspaceVfs({
        playerFiles: [{ path: 'src/main.c', content: '// second', mtimeSeq: 1 }],
      }),
      layout: { ...createDefaultDockedWorkbenchLayout(VIEWPORT), activeStageId: '1-1' },
      stageProgress: {},
    });

    const service = createWorkspaceService(storage);

    // Rename save-1
    const renamed = await service.renameSave('save-1', 'Renamed Save');
    expect(renamed.name).toBe('Renamed Save');

    // Duplicate save-1 (with files, snapshots, circuits)
    const duplicated = await service.duplicateSave('save-1', 'Duplicated Save');
    expect(duplicated.id).not.toBe('save-1');
    expect(duplicated.name).toBe('Duplicated Save');
    expect(duplicated.activeStageId).toBe('2-1');
    expect(duplicated.clearedCount).toBe(2);
    expect(duplicated.latestCertId).toBe('ch1-cert');

    expect(await storage.readText(`saves/${duplicated.id}/files/src/main.c`)).toBe(
      '// original code',
    );
    expect(
      await storage.readText(`saves/${duplicated.id}/snapshots/ch1-cert/files/src/main.c`),
    ).toBe('// cert1');
    expect(await storage.readText(`saves/${duplicated.id}/circuits/board.json`)).toBe(
      '{"nodes":[]}',
    );

    // Active save should still be save-2 (from initial saves)
    let listed = await service.listSaves();
    expect(listed.lastActiveSaveId).toBe('save-2');

    // Delete active save-2 -> lastActiveSaveId re-selects another ok save
    listed = await service.deleteSave('save-2');
    expect(listed.saves.some((s) => s.id === 'save-2')).toBe(false);
    expect(await storage.listKeys('saves/save-2')).toEqual([]);
    expect(listed.lastActiveSaveId).toBeTruthy();
    expect(listed.lastActiveSaveId).not.toBe('save-2');

    // Delete remaining saves -> lastActiveSaveId becomes null
    for (const s of [...listed.saves]) {
      listed = await service.deleteSave(s.id);
    }
    expect(listed.saves).toEqual([]);
    expect(listed.lastActiveSaveId).toBeNull();
  });

  it('saveWorkspace updates only the active save directory without affecting siblings', async () => {
    const storage = new InMemoryStorage();
    const service = createWorkspaceService(storage);

    const saveA = await service.createSave({ name: 'Save A', viewport: VIEWPORT });
    const saveB = await service.createSave({ name: 'Save B', viewport: VIEWPORT });

    // Switch back to Save A and save changes
    await service.loadSave(saveA.activeSaveId!, VIEWPORT);
    await service.save({
      playerFiles: [{ path: 'src/main.c', content: '// updated A', mtimeSeq: 5 }],
      layout: { ...saveA.layout, activeStageId: '1-2' },
      stageProgress: { '0-1': { status: 'cleared' } },
      milestoneSnapshots: {
        'ch1-cert': {
          certId: 'ch1-cert',
          capturedAt: '2026-12-03T12:00:00.000Z',
          files: [{ path: 'src/main.c', content: '// cert A', mtimeSeq: 5 }],
        },
      },
    });

    // Save A directory updated
    expect(await storage.readText(`saves/${saveA.activeSaveId}/files/src/main.c`)).toBe(
      '// updated A',
    );
    expect(
      await storage.readText(`saves/${saveA.activeSaveId}/snapshots/ch1-cert/files/src/main.c`),
    ).toBe('// cert A');
    const manifestA = JSON.parse(
      (await storage.readText(`saves/${saveA.activeSaveId}/save.json`))!,
    );
    expect(manifestA.activeStageId).toBe('1-2');
    expect(manifestA.name).toBe('Save A');

    // Save B directory untouched
    const reloadedB = await service.loadSave(saveB.activeSaveId!, VIEWPORT);
    expect(reloadedB.playerFiles.find((f) => f.path === 'src/main.c')?.content).not.toBe(
      '// updated A',
    );
    expect(reloadedB.stageProgress).toEqual({});
    expect(reloadedB.milestoneSnapshots).toEqual({});
  });

  it('loadWorkspace returns hasSavedWorkspace: false when empty and loads lastActiveSaveId when present', async () => {
    const storage = new InMemoryStorage();
    const service = createWorkspaceService(storage);

    const emptyLoad = await service.load(VIEWPORT);
    expect(emptyLoad.hasSavedWorkspace).toBe(false);
    expect(emptyLoad.activeSaveId).toBeUndefined();
    expect(emptyLoad.playerFiles.some((f) => f.path === 'src/main.c')).toBe(true);

    const s1 = await service.createSave({ name: 'Campaign 1', viewport: VIEWPORT });
    const s2 = await service.createSave({ name: 'Campaign 2', viewport: VIEWPORT });

    // Switch to s1 so lastActiveSaveId becomes s1
    await service.loadSave(s1.activeSaveId!, VIEWPORT);

    // Fresh service instance simulates app restart
    const restartedService = createWorkspaceService(storage);
    const restored = await restartedService.load(VIEWPORT);
    expect(restored.hasSavedWorkspace).toBe(true);
    expect(restored.activeSaveId).toBe(s1.activeSaveId);
    expect(restored.activeSaveName).toBe('Campaign 1');

    // Verify s2 is still there
    const listed = await restartedService.listSaves();
    expect(listed.saves.map((s) => s.id)).toContain(s2.activeSaveId);
  });

  it('registers Electron IPC handlers, preload bridge, and in-memory bridge for multi-save CRUD', async () => {
    // 1. In-memory bridge CRUD
    const bridge = createInMemoryWorkspaceBridge();
    const created = await bridge.createSave!({ name: 'InMem', viewport: VIEWPORT });
    expect(created.activeSaveName).toBe('InMem');
    const renamed = await bridge.renameSave!(created.activeSaveId!, 'InMem Renamed');
    expect(renamed.name).toBe('InMem Renamed');
    const dup = await bridge.duplicateSave!(created.activeSaveId!, 'InMem Copy');
    expect(dup.name).toBe('InMem Copy');
    const afterDelete = await bridge.deleteSave!(dup.id);
    expect(afterDelete.saves).toHaveLength(1);

    // 2. Electron IPC handler contract
    const handlers = new Map<string, (event: unknown, ...args: any[]) => unknown>();
    const fakeIpcMain: IpcMainLike = {
      handle: (channel, listener) => {
        handlers.set(channel, listener);
      },
      on: () => {},
    };
    registerWorkspaceIpcHandlers(new InMemoryStorage(), { ipcMain: fakeIpcMain });

    const ipcCreated = (await handlers.get(IPC_CHANNELS.SAVES_CREATE)!({}, {
      name: 'IPC Save',
      viewport: VIEWPORT,
    })) as Awaited<ReturnType<typeof bridge.loadWorkspace>>;
    expect(ipcCreated.activeSaveName).toBe('IPC Save');

    const ipcListed = (await handlers.get(IPC_CHANNELS.SAVES_LIST)!({})) as Awaited<
      ReturnType<NonNullable<typeof bridge.listSaves>>
    >;
    expect(ipcListed.saves).toHaveLength(1);

    await handlers.get(IPC_CHANNELS.SAVES_RENAME)!({}, ipcCreated.activeSaveId!, 'IPC Renamed');
    const ipcDup = (await handlers.get(IPC_CHANNELS.SAVES_DUPLICATE)!(
      {},
      ipcCreated.activeSaveId!,
      'IPC Copy',
    )) as Awaited<ReturnType<NonNullable<typeof bridge.duplicateSave>>>;
    const ipcLoaded = (await handlers.get(IPC_CHANNELS.SAVES_LOAD)!(
      {},
      ipcDup.id,
      VIEWPORT,
    )) as Awaited<ReturnType<typeof bridge.loadWorkspace>>;
    expect(ipcLoaded.activeSaveId).toBe(ipcDup.id);

    const ipcAfterDelete = (await handlers.get(IPC_CHANNELS.SAVES_DELETE)!({}, ipcDup.id)) as Awaited<
      ReturnType<NonNullable<typeof bridge.deleteSave>>
    >;
    expect(ipcAfterDelete.saves).toHaveLength(1);

    // 3. Preload bridge contract
    vi.resetModules();
    const exposedApis = new Map<string, Record<string, (...args: any[]) => any>>();
    const invokeMock = vi.fn(async () => undefined);
    vi.doMock('electron', () => ({
      contextBridge: {
        exposeInMainWorld: vi.fn((key: string, api: Record<string, (...args: any[]) => any>) => {
          exposedApis.set(key, api);
        }),
      },
      ipcRenderer: {
        invoke: invokeMock,
        send: vi.fn(),
        on: vi.fn(),
        removeListener: vi.fn(),
      },
    }));

    await import('../../src/main/preload');
    const api = exposedApis.get('chargeCraftApi');
    expect(api).toBeDefined();

    await api!.listSaves();
    await api!.createSave({ name: 'Preload', viewport: VIEWPORT });
    await api!.loadSave('s1', VIEWPORT);
    await api!.renameSave('s1', 'New');
    await api!.duplicateSave('s1', 'Copy');
    await api!.deleteSave('s1');
    await api!.exportSaveZip('s1');
    const dummyBytes = new Uint8Array([1, 2, 3]);
    await api!.importSaveZip({ zipBytes: dummyBytes, mode: 'new', viewport: VIEWPORT });

    expect(invokeMock).toHaveBeenCalledWith(IPC_CHANNELS.SAVES_LIST);
    expect(invokeMock).toHaveBeenCalledWith(IPC_CHANNELS.SAVES_CREATE, {
      name: 'Preload',
      viewport: VIEWPORT,
    });
    expect(invokeMock).toHaveBeenCalledWith(IPC_CHANNELS.SAVES_LOAD, 's1', VIEWPORT);
    expect(invokeMock).toHaveBeenCalledWith(IPC_CHANNELS.SAVES_RENAME, 's1', 'New');
    expect(invokeMock).toHaveBeenCalledWith(IPC_CHANNELS.SAVES_DUPLICATE, 's1', 'Copy');
    expect(invokeMock).toHaveBeenCalledWith(IPC_CHANNELS.SAVES_DELETE, 's1');
    expect(invokeMock).toHaveBeenCalledWith(IPC_CHANNELS.SAVES_EXPORT_ZIP, 's1');
    expect(invokeMock).toHaveBeenCalledWith(IPC_CHANNELS.SAVES_IMPORT_ZIP, {
      zipBytes: dummyBytes,
      mode: 'new',
      viewport: VIEWPORT,
    });
    vi.doUnmock('electron');
  });

  it('exports and imports v1~v4 ZIP via WorkspaceService/IPC, supporting new save vs overwrite and rejecting future_version', async () => {
    const storage = new InMemoryStorage();
    const service = createWorkspaceService(storage);
    const inMemoryBridge = createInMemoryWorkspaceBridge();
    expect(typeof inMemoryBridge.exportSaveZip).toBe('function');
    expect(typeof inMemoryBridge.importSaveZip).toBe('function');

    const first = await service.createSave({ name: 'Campaign One', viewport: VIEWPORT });
    await service.save({
      playerFiles: [
        { path: 'src/main.c', content: 'int main(void) { return 42; }\n', mtimeSeq: 5 },
      ],
      layout: { ...first.layout, activeStageId: '1-3' },
      stageProgress: {
        '0-1': { status: 'cleared', verifiedScenarioRev: 1 },
        '1-1': { status: 'cleared', verifiedScenarioRev: 1 },
      },
      milestoneSnapshots: {
        'ch1-cert': {
          certId: 'ch1-cert',
          capturedAt: '2026-12-01T00:00:00.000Z',
          files: [{ path: 'src/main.c', content: '// cert', mtimeSeq: 1 }],
        },
      },
    });

    // Add reserved circuit data and domains.hardware directly to store to verify v4 export/import preservation
    await storage.writeTextAtomic(
      `saves/${first.activeSaveId}/circuits/board.json`,
      '{"board":"evse-v1"}',
    );
    const firstRawManifest = JSON.parse(
      (await storage.readText(`saves/${first.activeSaveId}/save.json`))!,
    ) as Record<string, unknown>;
    const originalCreatedAt = firstRawManifest.createdAt as string;
    const hardwareDomain = {
      schemaVersion: 1,
      boardCircuitPath: 'circuits/board.json',
      stageCircuits: { '1-1': { path: 'circuits/stage-1-1.json', rev: 1 } },
    };
    firstRawManifest.domains = {
      ...(firstRawManifest.domains as Record<string, unknown>),
      hardware: hardwareDomain,
    };
    await storage.writeTextAtomic(
      `saves/${first.activeSaveId}/save.json`,
      JSON.stringify(firstRawManifest, null, 2),
    );

    const exported = await service.exportSaveZip(first.activeSaveId!);
    expect(exported.fileName).toContain('.zip');

    // Import as a new save -> creates second profile and activates it without mutating Campaign One
    const importedNew = await service.importSaveZip({
      zipBytes: exported.zipBytes,
      mode: 'new',
      saveName: 'Imported Copy',
      viewport: VIEWPORT,
    });
    expect(importedNew.activeSaveId).not.toBe(first.activeSaveId);
    expect(importedNew.activeSaveName).toBe('Imported Copy');
    expect(importedNew.playerFiles.find((f) => f.path === 'src/main.c')?.content).toBe(
      'int main(void) { return 42; }\n',
    );
    expect(importedNew.milestoneSnapshots?.['ch1-cert']?.files[0]?.content).toBe('// cert');
    expect(
      await storage.readText(`saves/${importedNew.activeSaveId}/circuits/board.json`),
    ).toBe('{"board":"evse-v1"}');
    const importedManifest = JSON.parse(
      (await storage.readText(`saves/${importedNew.activeSaveId}/save.json`))!,
    ) as { createdAt: string; domains: { hardware?: unknown } };
    expect(importedManifest.createdAt).toBe(originalCreatedAt);
    expect(importedManifest.domains.hardware).toEqual(hardwareDomain);

    // Import with overwrite -> updates target save in place
    const { createZipArchive } = await import('../../src/core/persistence/ZipArchive');
    const enc = new TextEncoder();
    const v3Zip = createZipArchive([
      { path: 'src/main.c', data: enc.encode('int main(void) { return 77; }\n') },
      {
        path: '.chargecraft/save.json',
        data: enc.encode(
          JSON.stringify({
            schemaVersion: 3,
            playerFiles: [
              { path: 'src/main.c', content: 'int main(void) { return 77; }\n', mtimeSeq: 9 },
            ],
            stageProgress: { '2-1': { status: 'cleared', verifiedScenarioRev: 1 } },
            milestoneSnapshots: {},
            workbenchLayout: { ...first.layout, activeStageId: '2-2' },
          }),
        ),
      },
    ]);

    const overwritten = await service.importSaveZip({
      zipBytes: v3Zip,
      mode: 'overwrite',
      targetSaveId: first.activeSaveId!,
      viewport: VIEWPORT,
    });
    expect(overwritten.activeSaveId).toBe(first.activeSaveId);
    expect(overwritten.playerFiles.find((f) => f.path === 'src/main.c')?.content).toBe(
      'int main(void) { return 77; }\n',
    );
    expect(overwritten.layout.activeStageId).toBe('2-2');

    // Reject future_version ZIP cleanly
    const futureZip = createZipArchive([
      { path: 'files/src/main.c', data: enc.encode('int main(void) { return 0; }\n') },
      {
        path: '.chargecraft/save.json',
        data: enc.encode(JSON.stringify({ schemaVersion: 99, id: 'future', name: 'Future' })),
      },
    ]);
    await expect(
      service.importSaveZip({
        zipBytes: futureZip,
        mode: 'new',
        viewport: VIEWPORT,
      }),
    ).rejects.toBeInstanceOf(SaveQuarantineError);

    // Reject corrupt ZIP in overwrite mode without mutating target save
    await expect(
      service.importSaveZip({
        zipBytes: new Uint8Array([1, 2, 3, 4]),
        mode: 'overwrite',
        targetSaveId: first.activeSaveId!,
        viewport: VIEWPORT,
      }),
    ).rejects.toThrow();

    const reloadedTarget = await service.loadSave(first.activeSaveId!, VIEWPORT);
    expect(reloadedTarget.playerFiles.find((f) => f.path === 'src/main.c')?.content).toBe(
      'int main(void) { return 77; }\n',
    );

    // Ensure store list still has only the 2 valid saves
    const listed = await service.listSaves();
    expect(listed.saves).toHaveLength(2);
  });

  it('resets workspace atomically via bridge.resetWorkspace and IPC handler', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const initial = await bridge.loadWorkspace(VIEWPORT);
    await bridge.saveWorkspace({
      playerFiles: [
        ...initial.playerFiles.filter((f) => f.path !== 'src/main.c'),
        { path: 'src/main.c', content: '// custom', mtimeSeq: 2 },
        { path: 'src/extra.c', content: 'int x = 1;\n', mtimeSeq: 3 },
      ],
      layout: { ...initial.layout, activeMode: 'lab', activeStageId: '1-4' },
      stageProgress: { '0-1': { status: 'cleared' }, '1-1': { status: 'cleared' } },
      milestoneSnapshots: {
        'ch1-cert': {
          certId: 'ch1-cert',
          capturedAt: '2026-01-01T00:00:00.000Z',
          files: [{ path: 'src/main.c', content: '// snap', mtimeSeq: 1 }],
        },
      },
      buildConfig: {
        ...initial.buildConfig!,
        optLevel: '-O2',
        wall: true,
      },
    });

    const bridgeReset = await bridge.resetWorkspace!(VIEWPORT);
    expect(bridgeReset.hasSavedWorkspace).toBe(true);
    expect(bridgeReset.playerFiles.some((f) => f.path === 'src/extra.c')).toBe(false);
    expect(bridgeReset.stageProgress).toEqual({});
    expect(bridgeReset.milestoneSnapshots).toEqual({});
    expect(bridgeReset.layout.activeMode).toBe('tech_tree');
    expect(bridgeReset.layout.activeStageId).toBe('0-1');
    expect(bridgeReset.layout.leftSidebar.view).toBe('briefing');
    expect(bridgeReset.buildConfig?.optLevel).toBe('-O0');
    expect(bridgeReset.buildConfig?.wall).toBe(false);

    const bridgeReloaded = await bridge.loadWorkspace(VIEWPORT);
    expect(bridgeReloaded.hasSavedWorkspace).toBe(true);
    expect(bridgeReloaded.playerFiles.some((f) => f.path === 'src/extra.c')).toBe(false);
    expect(bridgeReloaded.stageProgress).toEqual({});
    expect(bridgeReloaded.milestoneSnapshots).toEqual({});

    // Electron IPC handler contract
    const handlers = new Map<string, (event: unknown, ...args: any[]) => unknown>();
    const fakeIpcMain: IpcMainLike = {
      handle: (channel, listener) => {
        handlers.set(channel, listener);
      },
      on: () => {},
    };
    const ipcStorage = new InMemoryStorage();
    registerWorkspaceIpcHandlers(ipcStorage, { ipcMain: fakeIpcMain });
    const saveHandler = handlers.get(IPC_CHANNELS.WORKSPACE_SAVE);
    const resetHandler = handlers.get(IPC_CHANNELS.WORKSPACE_RESET);
    const loadHandler = handlers.get(IPC_CHANNELS.WORKSPACE_LOAD);
    expect(resetHandler).toBeDefined();

    const dirtyLayout = createDefaultDockedWorkbenchLayout(VIEWPORT);
    dirtyLayout.activeMode = 'lab';
    dirtyLayout.activeStageId = '2-1';

    await saveHandler!({}, {
      playerFiles: [{ path: 'src/extra.c', content: 'int y = 2;\n', mtimeSeq: 1 }],
      layout: dirtyLayout,
      stageProgress: { '0-1': { status: 'cleared' } },
      milestoneSnapshots: {},
    });

    const ipcResetDto = (await resetHandler!({}, VIEWPORT)) as Awaited<
      ReturnType<typeof bridge.loadWorkspace>
    >;
    expect(ipcResetDto.hasSavedWorkspace).toBe(true);
    expect(ipcResetDto.playerFiles.some((f) => f.path === 'src/extra.c')).toBe(false);
    expect(ipcResetDto.stageProgress).toEqual({});
    expect(ipcResetDto.layout.activeMode).toBe('tech_tree');
    expect(ipcResetDto.layout.activeStageId).toBe('0-1');

    const ipcReloaded = (await loadHandler!({}, VIEWPORT)) as Awaited<
      ReturnType<typeof bridge.loadWorkspace>
    >;
    expect(ipcReloaded.hasSavedWorkspace).toBe(true);
    expect(ipcReloaded.playerFiles.some((f) => f.path === 'src/extra.c')).toBe(false);
    expect(ipcReloaded.stageProgress).toEqual({});
  });
});
