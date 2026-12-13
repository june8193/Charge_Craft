import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createDefaultDockedWorkbenchLayout,
  isDockedWorkbenchLayout,
} from '../../src/core/persistence/DockedWorkbenchLayout';
import {
  InMemoryStorage,
  type StorageBackend,
} from '../../src/core/persistence/StorageBackend';
function createLegacyFloatingLayoutFixture(
  overrides: { activeStageId?: string; activeFilePath?: string } = {},
) {
  return {
    windows: {
      mainEditor: {
        x: 40,
        y: 50,
        width: 640,
        height: 480,
        isOpen: true,
        isMinimized: false,
        isSnappedLeft: false,
        zIndex: 10,
      },
    },
    activeMode: 'lab',
    activeFilePath: overrides.activeFilePath ?? 'src/main.c',
    activeStageId: overrides.activeStageId ?? '1-1',
    folderTreeExpanded: true,
  };
}
import {
  CURRENT_SCHEMA_VERSION,
  SaveDirectoryStore,
  SaveQuarantineError,
  type SaveManifestV4,
} from '../../src/core/persistence/SaveDirectoryStore';
import {
  createDefaultSaveMigrationRegistry,
  type MigratedSaveBundle,
} from '../../src/core/persistence/SaveMigration';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { LocalFsStorage } from '../../src/main/LocalFsStorage';

const VIEWPORT = { width: 1440, height: 900 };

function useTempFsStorage() {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn();
    }
  });

  return async (prefix: string): Promise<StorageBackend> => {
    const dir = await mkdtemp(join(tmpdir(), prefix));
    cleanups.push(async () => {
      await rm(dir, { recursive: true, force: true });
    });
    return new LocalFsStorage(dir);
  };
}

describe('SaveDirectoryStore & SaveManifestV4', () => {
  const createTempFsStorage = useTempFsStorage();

  it('persists SaveManifestV4 with files/ as SSOT, promotes activeStageId, excludes binary artifacts, and preserves hardware/circuits', async () => {
    const storage = await createTempFsStorage('chargecraft-saves-');
    const store = new SaveDirectoryStore(storage);

    const vfs = new WorkspaceVfs();
    vfs.write('src/main.c', 'int main(void) { return 0; }\n');
    vfs.write('include/hal.h', '#pragma once\n');
    vfs.write('build/main.i', 'preprocessed');
    vfs.write('build/main.o', 'obj');
    vfs.write('build/app.elf', 'elf');

    const layout = createDefaultDockedWorkbenchLayout(VIEWPORT);
    layout.activeStageId = '2-1';

    await store.saveSave('save-alpha', {
      name: 'Alpha Campaign',
      vfs,
      layout,
      stageProgress: {
        '1-1': { status: 'cleared', clearedAt: '2026-01-01T00:00:00.000Z', verifiedScenarioRev: 1 },
      },
      milestoneSnapshots: {
        'ch1-cert': {
          certId: 'ch1-cert',
          capturedAt: '2026-01-01T00:00:00.000Z',
          files: [
            { path: 'src/main.c', content: '// cert snapshot', mtimeSeq: 1 },
            { path: 'build/cert.elf', content: 'ELF', mtimeSeq: 2 },
          ],
        },
      },
      hardware: {
        schemaVersion: 1,
        boardCircuitPath: 'circuits/board.json',
        stageCircuits: { '2-1': { path: 'circuits/stage-2-1.json', rev: 2 } },
      },
      circuitFiles: {
        'board.json': '{"nodes":[]}',
      },
    });

    // Verify save.json structure
    const rawManifest = await storage.readText('saves/save-alpha/save.json');
    expect(rawManifest).not.toBeNull();
    const manifest = JSON.parse(rawManifest!) as SaveManifestV4;

    expect(manifest.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(manifest.id).toBe('save-alpha');
    expect(manifest.name).toBe('Alpha Campaign');
    expect(manifest.activeStageId).toBe('2-1');
    expect(manifest.workbenchLayout.activeStageId).toBe('2-1');
    expect(manifest.domains.firmware.schemaVersion).toBe(1);
    expect(Object.keys(manifest.domains.firmware.fileMeta).sort()).toEqual([
      'include/hal.h',
      'src/main.c',
    ]);
    expect(manifest.domains.hardware).toEqual({
      schemaVersion: 1,
      boardCircuitPath: 'circuits/board.json',
      stageCircuits: { '2-1': { path: 'circuits/stage-2-1.json', rev: 2 } },
    });
    expect(manifest.milestoneSnapshots['ch1-cert']).toEqual({
      certId: 'ch1-cert',
      capturedAt: '2026-01-01T00:00:00.000Z',
      filesPath: 'snapshots/ch1-cert/files',
    });
    // SSOT: no source content embedded in save.json
    expect(rawManifest).not.toContain('int main(void)');

    // Verify files/ and snapshots/ and circuits/ on disk
    expect(await storage.readText('saves/save-alpha/files/src/main.c')).toBe('int main(void) { return 0; }\n');
    expect(await storage.readText('saves/save-alpha/files/include/hal.h')).toBe('#pragma once\n');
    expect(await storage.readText('saves/save-alpha/files/build/main.o')).toBeNull();
    expect(await storage.readText('saves/save-alpha/files/build/main.i')).toBeNull();
    expect(await storage.readText('saves/save-alpha/files/build/app.elf')).toBeNull();
    expect(await storage.readText('saves/save-alpha/snapshots/ch1-cert/files/src/main.c')).toBe('// cert snapshot');
    expect(await storage.readText('saves/save-alpha/snapshots/ch1-cert/files/build/cert.elf')).toBeNull();
    expect(await storage.readText('saves/save-alpha/circuits/board.json')).toBe('{"nodes":[]}');

    // SSOT check: modifying files/ on disk is reflected on load
    await storage.writeTextAtomic('saves/save-alpha/files/src/main.c', 'int main(void) { return 7; }\n');

    const loaded = await store.loadSave('save-alpha', { viewport: VIEWPORT });
    expect(loaded.vfs.read('src/main.c')?.content).toBe('int main(void) { return 7; }\n');
    expect(loaded.manifest.activeStageId).toBe('2-1');
    expect(loaded.milestoneSnapshots['ch1-cert']?.files).toEqual([
      { path: 'src/main.c', content: '// cert snapshot', mtimeSeq: 1 },
    ]);
    expect(loaded.hardware?.boardCircuitPath).toBe('circuits/board.json');
    expect(loaded.circuitFiles).toEqual({ 'board.json': '{"nodes":[]}' });

    // Deleting a file in VFS and re-saving removes it from files/
    loaded.vfs.delete('include/hal.h');
    await store.saveSave('save-alpha', {
      name: 'Alpha Campaign',
      vfs: loaded.vfs,
      layout: loaded.layout,
      stageProgress: loaded.stageProgress,
      milestoneSnapshots: loaded.milestoneSnapshots,
      buildConfig: loaded.buildConfig,
      hardware: loaded.hardware,
    });
    expect(await storage.readText('saves/save-alpha/files/include/hal.h')).toBeNull();
  });
});

describe('SaveMigrationRegistry (v1 -> v2 -> v3 -> v4)', () => {
  it('migrates v1 sequentially through v2 and v3 into v4 bundle with scenario revision check', () => {
    const registry = createDefaultSaveMigrationRegistry();
    const layout = createLegacyFloatingLayoutFixture({ activeStageId: '1-2' });

    const v1 = {
      schemaVersion: 1,
      playerFiles: [
        { path: 'src/main.c', content: 'int main() { return 1; }', mtimeSeq: 5 },
        { path: 'build/main.o', content: 'OBJ', mtimeSeq: 6 },
      ],
      stageProgress: {
        '1-1': { status: 'cleared', clearedAt: '2026-01-01T00:00:00.000Z', verifiedScenarioRev: 1 },
        '1-2': { status: 'cleared', clearedAt: '2026-01-02T00:00:00.000Z', verifiedScenarioRev: 2 },
      },
      workbenchLayout: layout,
    };

    const bundle: MigratedSaveBundle = registry.run(v1, {
      defaultViewport: VIEWPORT,
      saveId: 'default',
      saveName: '기본 세이브',
      now: '2026-06-01T00:00:00.000Z',
      stageScenarioRevs: {
        '1-2': 2, // v2->v3 shifts '1-1' -> '1-2' (rev 1 < 2 => needs_reverify)
        '1-3': 2, // v2->v3 shifts '1-2' -> '1-3' (rev 2 == 2 => stays cleared)
      },
    });

    expect(bundle.manifest.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(bundle.manifest.id).toBe('default');
    expect(bundle.manifest.name).toBe('기본 세이브');
    // v2->v3 shifted activeStageId '1-2' -> '1-3'
    expect(bundle.manifest.activeStageId).toBe('1-3');
    expect(bundle.manifest.workbenchLayout.activeStageId).toBe('1-3');
    expect(bundle.manifest.stageProgress['1-2']?.status).toBe('needs_reverify');
    expect(bundle.manifest.stageProgress['1-3']?.status).toBe('cleared');
    expect(bundle.manifest.domains.firmware.fileMeta).toEqual({
      'src/main.c': { mtimeSeq: 5 },
    });
    expect(bundle.playerFiles).toEqual([
      { path: 'src/main.c', content: 'int main() { return 1; }', mtimeSeq: 5 },
    ]);
  });

  it('migrates v2 and v3 envelopes into v4 including milestoneSnapshots', () => {
    const registry = createDefaultSaveMigrationRegistry();
    const layout = createLegacyFloatingLayoutFixture({ activeStageId: '1-5' });

    const v2 = {
      schemaVersion: 2,
      playerFiles: [{ path: 'Makefile', content: 'all:', mtimeSeq: 1 }],
      stageProgress: { '1-5': { status: 'cleared', verifiedScenarioRev: 1 } },
      milestoneSnapshots: {
        '1-5': {
          certId: '1-5',
          capturedAt: '2026-02-01T00:00:00.000Z',
          files: [{ path: 'src/cert.c', content: '// cert', mtimeSeq: 1 }],
        },
      },
      workbenchLayout: layout,
    };

    const fromV2 = registry.run(v2, {
      defaultViewport: VIEWPORT,
      saveId: 's2',
      saveName: 'From V2',
      now: '2026-06-01T00:00:00.000Z',
    });

    expect(fromV2.manifest.activeStageId).toBe('ch1-cert');
    expect(fromV2.manifest.milestoneSnapshots['ch1-cert']).toEqual({
      certId: 'ch1-cert',
      capturedAt: '2026-02-01T00:00:00.000Z',
      filesPath: 'snapshots/ch1-cert/files',
    });
    expect(fromV2.snapshotFiles['ch1-cert']).toEqual([
      { path: 'src/cert.c', content: '// cert', mtimeSeq: 1 },
    ]);

    const v3 = {
      schemaVersion: 3,
      playerFiles: [{ path: 'src/app.c', content: '// app', mtimeSeq: 2 }],
      stageProgress: { '2-1': { status: 'cleared', verifiedScenarioRev: 1 } },
      milestoneSnapshots: {},
      workbenchLayout: layout,
    };
    const fromV3 = registry.run(v3, {
      defaultViewport: VIEWPORT,
      saveId: 's3',
      saveName: 'From V3',
      now: '2026-06-01T00:00:00.000Z',
    });
    expect(fromV3.manifest.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(fromV3.playerFiles).toEqual([{ path: 'src/app.c', content: '// app', mtimeSeq: 2 }]);
  });
});

describe('Pre-migration backups and legacy workspace.json auto-migration', () => {
  const createTempFsStorage = useTempFsStorage();

  it('backs up legacy workspace.json to backups/ before auto-migrating to saves/<saveId>/ and saves/index.json', async () => {
    const storage = await createTempFsStorage('chargecraft-legacy-');
    const layout = createLegacyFloatingLayoutFixture({ activeStageId: '1-2' });

    const legacyV2 = {
      schemaVersion: 2,
      playerFiles: [
        { path: 'src/main.c', content: 'int main() { return 42; }', mtimeSeq: 3 },
        { path: 'build/main.o', content: 'ELF_OBJ', mtimeSeq: 4 },
      ],
      stageProgress: {
        '1-1': { status: 'cleared', clearedAt: '2026-01-01T00:00:00.000Z', verifiedScenarioRev: 1 },
      },
      milestoneSnapshots: {
        '1-5': {
          certId: '1-5',
          capturedAt: '2026-01-05T00:00:00.000Z',
          files: [{ path: 'src/main.c', content: '// cert', mtimeSeq: 1 }],
        },
      },
      workbenchLayout: layout,
    };

    const rawLegacy = JSON.stringify(legacyV2);
    await storage.writeTextAtomic('workspace.json', rawLegacy);

    const store = new SaveDirectoryStore(storage);
    const listed = await store.listSaves({ defaultViewport: VIEWPORT });

    expect(listed.lastActiveSaveId).toBe('default');
    expect(listed.saves).toHaveLength(1);
    expect(listed.saves[0]).toMatchObject({
      id: 'default',
      status: 'ok',
      schemaVersion: CURRENT_SCHEMA_VERSION,
      activeStageId: '1-3', // v2->v3 shifted 1-2 -> 1-3
      clearedCount: 1,
      latestCertId: 'ch1-cert',
    });

    // Original backed up under backups/
    const backupKeys = await storage.listKeys('backups');
    expect(backupKeys.length).toBe(1);
    expect(backupKeys[0]).toMatch(/^backups\/[^/]+\/workspace\.json$/);
    expect(await storage.readText(backupKeys[0]!)).toBe(rawLegacy);

    // Migrated files on disk under saves/default/
    expect(await storage.readText('saves/default/files/src/main.c')).toBe('int main() { return 42; }');
    expect(await storage.readText('saves/default/files/build/main.o')).toBeNull();
    expect(await storage.readText('saves/default/snapshots/ch1-cert/files/src/main.c')).toBe('// cert');
    expect(await storage.readText('workspace.json')).toBeNull();

    // Load the migrated save
    const loaded = await store.loadSave('default', { viewport: VIEWPORT });
    expect(loaded.vfs.read('src/main.c')?.content).toBe('int main() { return 42; }');
    expect(loaded.stageProgress['1-2']?.status).toBe('cleared');
  });

  it('backs up an existing v3 save directory to backups/ before migrating it to v4 on load', async () => {
    const storage = await createTempFsStorage('chargecraft-legacy-');
    const layout = createLegacyFloatingLayoutFixture({ activeStageId: '2-2' });

    const v3 = {
      schemaVersion: 3,
      playerFiles: [{ path: 'src/hal.c', content: '// hal v3', mtimeSeq: 2 }],
      stageProgress: { '2-1': { status: 'cleared', verifiedScenarioRev: 1 } },
      milestoneSnapshots: {},
      workbenchLayout: layout,
    };
    const rawV3 = JSON.stringify(v3);
    await storage.writeTextAtomic('saves/campaign-1/save.json', rawV3);

    const store = new SaveDirectoryStore(storage);
    const loaded = await store.loadSave('campaign-1', { viewport: VIEWPORT });

    expect(loaded.manifest.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(loaded.vfs.read('src/hal.c')?.content).toBe('// hal v3');

    const backupKeys = await storage.listKeys('backups');
    expect(backupKeys.some((k) => k.endsWith('/save.json'))).toBe(true);
    const backupSaveKey = backupKeys.find((k) => k.endsWith('/save.json'))!;
    expect(await storage.readText(backupSaveKey)).toBe(rawV3);

    const updatedManifest = JSON.parse(
      (await storage.readText('saves/campaign-1/save.json'))!,
    ) as SaveManifestV4;
    expect(updatedManifest.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
  });
});

describe('Quarantine: future_version protection and corrupt save isolation', () => {
  it('quarantines future_version and corrupt saves, blocks load/overwrite, and keeps healthy saves working', async () => {
    const storage = new InMemoryStorage();
    const store = new SaveDirectoryStore(storage);

    // 1. Healthy save
    const vfs = new WorkspaceVfs();
    vfs.write('src/main.c', 'int main() { return 0; }');
    await store.saveSave('healthy', {
      name: 'Healthy Save',
      vfs,
      layout: createDefaultDockedWorkbenchLayout(VIEWPORT),
      stageProgress: { '1-1': { status: 'cleared' } },
    });

    // 2. Future version save
    const futureRaw = JSON.stringify({
      schemaVersion: CURRENT_SCHEMA_VERSION + 5,
      id: 'future',
      name: 'Future Save',
    });
    await storage.writeTextAtomic('saves/future/save.json', futureRaw);

    // 3. Corrupt JSON save
    await storage.writeTextAtomic('saves/corrupt-json/save.json', '{not valid json');

    // 4. Missing save.json (only orphan file in saves/missing-manifest/)
    await storage.writeTextAtomic('saves/missing-manifest/files/src/a.c', '// orphan');

    // 5. Missing required fields
    await storage.writeTextAtomic(
      'saves/corrupt-fields/save.json',
      JSON.stringify({ schemaVersion: CURRENT_SCHEMA_VERSION, id: 'corrupt-fields', name: 'Broken' }),
    );

    const listed = await store.listSaves({ defaultViewport: VIEWPORT });
    const byId = new Map(listed.saves.map((s) => [s.id, s]));

    expect(byId.get('healthy')?.status).toBe('ok');
    expect(byId.get('future')?.status).toBe('future_version');
    expect(byId.get('corrupt-json')?.status).toBe('corrupt');
    expect(byId.get('missing-manifest')?.status).toBe('corrupt');
    expect(byId.get('corrupt-fields')?.status).toBe('corrupt');

    // Load & overwrite blocked for future_version
    await expect(store.loadSave('future', { viewport: VIEWPORT })).rejects.toThrow(SaveQuarantineError);
    await expect(
      store.saveSave('future', {
        name: 'Overwrite Attempt',
        vfs,
        layout: createDefaultDockedWorkbenchLayout(VIEWPORT),
        stageProgress: {},
      }),
    ).rejects.toThrow(SaveQuarantineError);
    expect(await storage.readText('saves/future/save.json')).toBe(futureRaw);

    // Load & overwrite blocked for corrupt saves
    await expect(store.loadSave('corrupt-json', { viewport: VIEWPORT })).rejects.toThrow(
      SaveQuarantineError,
    );
    await expect(
      store.saveSave('corrupt-json', {
        name: 'Overwrite Attempt',
        vfs,
        layout: createDefaultDockedWorkbenchLayout(VIEWPORT),
        stageProgress: {},
      }),
    ).rejects.toThrow(SaveQuarantineError);
    await expect(store.loadSave('corrupt-fields', { viewport: VIEWPORT })).rejects.toThrow(
      SaveQuarantineError,
    );

    // Healthy save still loads cleanly
    const loadedHealthy = await store.loadSave('healthy', { viewport: VIEWPORT });
    expect(loadedHealthy.vfs.read('src/main.c')?.content).toBe('int main() { return 0; }');
  });

  it('does not crash or overwrite when legacy workspace.json is future_version or corrupt', async () => {
    const storageFuture = new InMemoryStorage();
    const futureLegacy = JSON.stringify({ schemaVersion: 99 });
    await storageFuture.writeTextAtomic('workspace.json', futureLegacy);

    const storeFuture = new SaveDirectoryStore(storageFuture);
    const resFuture = await storeFuture.listSaves({ defaultViewport: VIEWPORT });
    expect(resFuture.saves).toEqual([]);
    expect(await storageFuture.readText('workspace.json')).toBe(futureLegacy);

    const storageCorrupt = new InMemoryStorage();
    await storageCorrupt.writeTextAtomic('workspace.json', '{bad');
    const storeCorrupt = new SaveDirectoryStore(storageCorrupt);
    const resCorrupt = await storeCorrupt.listSaves({ defaultViewport: VIEWPORT });
    expect(resCorrupt.saves).toEqual([]);
    expect(await storageCorrupt.readText('workspace.json')).toBe('{bad');
  });
});

describe('SaveMigrationRegistry & SaveDirectoryStore strict DockedWorkbenchLayout normalization', () => {
  it('converts legacy floating layouts in v1, v2, and v3 saves into DockedWorkbenchLayout during SaveMigrationRegistry.run()', () => {
    const registry = createDefaultSaveMigrationRegistry();
    const floatingV1 = createLegacyFloatingLayoutFixture({
      activeStageId: '1-2',
      activeFilePath: 'src/hal.c',
    });

    const v1Bundle = registry.run(
      {
        schemaVersion: 1,
        playerFiles: [{ path: 'src/hal.c', content: '// hal', mtimeSeq: 1 }],
        stageProgress: { '1-1': { status: 'cleared', verifiedScenarioRev: 1 } },
        workbenchLayout: floatingV1,
      },
      {
        defaultViewport: VIEWPORT,
        saveId: 'v1-mig',
        saveName: 'V1 Migrated',
        now: '2026-12-12T00:00:00.000Z',
      },
    );

    expect(isDockedWorkbenchLayout(v1Bundle.manifest.workbenchLayout)).toBe(true);
    expect(v1Bundle.manifest.workbenchLayout.schemaVersion).toBe(2);
    // v1->v2->v3 shifts 1-2 -> 1-3
    expect(v1Bundle.manifest.activeStageId).toBe('1-3');
    expect(v1Bundle.manifest.workbenchLayout.activeStageId).toBe('1-3');
    expect(v1Bundle.manifest.workbenchLayout.editor.primaryPane.tabs).toEqual([
      { kind: 'file', path: 'src/hal.c' },
    ]);

    const floatingV3 = createLegacyFloatingLayoutFixture({
      activeStageId: '2-2',
      activeFilePath: 'src/pwm.c',
    });

    const v3Bundle = registry.run(
      {
        schemaVersion: 3,
        playerFiles: [{ path: 'src/pwm.c', content: '// pwm', mtimeSeq: 2 }],
        stageProgress: {},
        milestoneSnapshots: {},
        workbenchLayout: floatingV3,
      },
      {
        defaultViewport: VIEWPORT,
        saveId: 'v3-mig',
        saveName: 'V3 Migrated',
        now: '2026-12-12T00:00:00.000Z',
      },
    );

    expect(isDockedWorkbenchLayout(v3Bundle.manifest.workbenchLayout)).toBe(true);
    expect(v3Bundle.manifest.workbenchLayout.schemaVersion).toBe(2);
    expect(v3Bundle.manifest.activeStageId).toBe('2-2');
    expect(v3Bundle.manifest.workbenchLayout.editor.primaryPane.tabs).toEqual([
      { kind: 'file', path: 'src/pwm.c' },
    ]);
  });

  it('loads old schemaVersion 4 manifests containing legacy floating workbenchLayout without quarantine and normalizes to DockedWorkbenchLayout', async () => {
    const storage = new InMemoryStorage();
    const store = new SaveDirectoryStore(storage);

    const legacyFloating = createLegacyFloatingLayoutFixture({
      activeStageId: '2-1',
      activeFilePath: 'src/app.c',
    });

    await storage.writeTextAtomic('saves/old-v4/files/src/app.c', 'int app(void) { return 0; }\n');
    await storage.writeTextAtomic(
      'saves/old-v4/save.json',
      JSON.stringify({
        schemaVersion: CURRENT_SCHEMA_VERSION,
        id: 'old-v4',
        name: 'Old V4 Save',
        createdAt: '2026-11-01T00:00:00.000Z',
        updatedAt: '2026-11-02T00:00:00.000Z',
        activeStageId: '2-1',
        stageProgress: { '1-1': { status: 'cleared', verifiedScenarioRev: 1 } },
        milestoneSnapshots: {},
        workbenchLayout: legacyFloating,
        domains: {
          firmware: {
            schemaVersion: 1,
            fileMeta: { 'src/app.c': { mtimeSeq: 1 } },
          },
        },
      }),
    );

    const listed = await store.listSaves({ defaultViewport: VIEWPORT });
    expect(listed.saves.find((s) => s.id === 'old-v4')?.status).toBe('ok');

    const loaded = await store.loadSave('old-v4', { viewport: VIEWPORT });
    expect(isDockedWorkbenchLayout(loaded.layout)).toBe(true);
    expect(isDockedWorkbenchLayout(loaded.manifest.workbenchLayout)).toBe(true);
    expect(loaded.manifest.workbenchLayout.schemaVersion).toBe(2);
    expect(loaded.manifest.workbenchLayout.activeStageId).toBe('2-1');
    expect(loaded.manifest.workbenchLayout.editor.primaryPane.tabs).toEqual([
      { kind: 'file', path: 'src/app.c' },
    ]);
  });

  it('upcasts v4 to v5 preserving 0-1~ch2-cert (+b1) and snapshots while marking Ch 3+ cleared stages needs_reverify and keeping files/ SSOT intact', async () => {
    expect(CURRENT_SCHEMA_VERSION).toBe(5);

    const registry = createDefaultSaveMigrationRegistry();
    const layout = createDefaultDockedWorkbenchLayout(VIEWPORT);
    layout.activeStageId = '4-1';

    const v4Input = {
      schemaVersion: 4,
      id: 'v4-evcc',
      name: 'EVCC Upgrade Save',
      createdAt: '2026-10-01T00:00:00.000Z',
      updatedAt: '2026-10-10T00:00:00.000Z',
      activeStageId: '4-1',
      stageProgress: {
        '0-1': { status: 'cleared', clearedAt: '2026-10-01T01:00:00.000Z', verifiedScenarioRev: 1 },
        '1-1': { status: 'cleared', clearedAt: '2026-10-01T02:00:00.000Z', verifiedScenarioRev: 1 },
        'ch1-cert': { status: 'cleared', clearedAt: '2026-10-02T00:00:00.000Z', verifiedScenarioRev: 1 },
        '2-1': { status: 'cleared', clearedAt: '2026-10-03T00:00:00.000Z', verifiedScenarioRev: 1 },
        b1: { status: 'cleared', clearedAt: '2026-10-03T01:00:00.000Z', verifiedScenarioRev: 1 },
        'ch2-cert': { status: 'cleared', clearedAt: '2026-10-04T00:00:00.000Z', verifiedScenarioRev: 1 },
        '3-1': { status: 'cleared', clearedAt: '2026-10-05T00:00:00.000Z', verifiedScenarioRev: 1 },
        'ch3-cert': { status: 'cleared', clearedAt: '2026-10-06T00:00:00.000Z', verifiedScenarioRev: 1 },
        '4-1': { status: 'not_started' },
        '5-1': { status: 'cleared', clearedAt: '2026-10-07T00:00:00.000Z', verifiedScenarioRev: 1 },
      },
      milestoneSnapshots: {
        'ch1-cert': {
          certId: 'ch1-cert',
          capturedAt: '2026-10-02T00:00:00.000Z',
          filesPath: 'snapshots/ch1-cert/files',
        },
        'ch2-cert': {
          certId: 'ch2-cert',
          capturedAt: '2026-10-04T00:00:00.000Z',
          filesPath: 'snapshots/ch2-cert/files',
        },
      },
      workbenchLayout: layout,
      domains: {
        firmware: {
          schemaVersion: 1,
          fileMeta: { 'src/main.c': { mtimeSeq: 3 } },
        },
      },
    };

    const migrated = registry.run(v4Input, {
      defaultViewport: VIEWPORT,
      saveId: 'v4-evcc',
      saveName: 'EVCC Upgrade Save',
      now: '2026-12-13T00:00:00.000Z',
    });

    expect(migrated.manifest.schemaVersion).toBe(5);
    expect(migrated.manifest.stageProgress['0-1']?.status).toBe('cleared');
    expect(migrated.manifest.stageProgress['ch1-cert']?.status).toBe('cleared');
    expect(migrated.manifest.stageProgress.b1?.status).toBe('cleared');
    expect(migrated.manifest.stageProgress['ch2-cert']?.status).toBe('cleared');
    expect(migrated.manifest.stageProgress['3-1']?.status).toBe('needs_reverify');
    expect(migrated.manifest.stageProgress['ch3-cert']?.status).toBe('needs_reverify');
    expect(migrated.manifest.stageProgress['4-1']?.status).toBe('not_started');
    expect(migrated.manifest.stageProgress['5-1']?.status).toBe('needs_reverify');
    expect(migrated.manifest.milestoneSnapshots['ch1-cert']).toBeDefined();
    expect(migrated.manifest.milestoneSnapshots['ch2-cert']).toBeDefined();

    // Also verify SaveDirectoryStore preserves files/ SSOT and snapshots/ on disk during v4->v5 migration
    const storage = new InMemoryStorage();
    const store = new SaveDirectoryStore(storage);
    await storage.writeTextAtomic('saves/v4-evcc/save.json', JSON.stringify(v4Input));
    await storage.writeTextAtomic('saves/v4-evcc/files/src/main.c', 'int main(void) { return 42; }\n');
    await storage.writeTextAtomic(
      'saves/v4-evcc/snapshots/ch2-cert/files/src/main.c',
      'int main(void) { return 2; }\n',
    );

    const loaded = await store.loadSave('v4-evcc', { viewport: VIEWPORT });
    expect(loaded.manifest.schemaVersion).toBe(5);
    expect(loaded.vfs.read('src/main.c')?.content).toBe('int main(void) { return 42; }\n');
    expect(loaded.milestoneSnapshots['ch2-cert']?.files[0]?.content).toBe(
      'int main(void) { return 2; }\n',
    );
    expect(loaded.manifest.stageProgress['ch2-cert']?.status).toBe('cleared');
    expect(loaded.manifest.stageProgress['3-1']?.status).toBe('needs_reverify');
    expect(loaded.manifest.stageProgress['ch3-cert']?.status).toBe('needs_reverify');

    const persisted = JSON.parse((await storage.readText('saves/v4-evcc/save.json'))!) as {
      schemaVersion: number;
    };
    expect(persisted.schemaVersion).toBe(5);
  });
});
