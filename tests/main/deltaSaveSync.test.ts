import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createDefaultDockedWorkbenchLayout } from '../../src/core/persistence/DockedWorkbenchLayout';
import {
  InMemoryStorage,
  type StorageBackend,
} from '../../src/core/persistence/StorageBackend';
import { LocalFsStorage } from '../../src/main/LocalFsStorage';
import { createWorkspaceService } from '../../src/main/workspaceService';

const VIEWPORT = { width: 1280, height: 720 };

interface InstrumentedStorage {
  storage: StorageBackend;
  writes: string[];
  deletes: string[];
  resetCounts: () => void;
}

function instrumentStorage(inner: StorageBackend): InstrumentedStorage {
  const writes: string[] = [];
  const deletes: string[] = [];

  const storage: StorageBackend = {
    readText: (key) => inner.readText(key),
    writeTextAtomic: async (key, content) => {
      writes.push(key);
      await inner.writeTextAtomic(key, content);
    },
    listKeys: (prefix) => inner.listKeys(prefix),
    deleteKey: async (key) => {
      deletes.push(key);
      await inner.deleteKey(key);
    },
    deleteTree: (prefix) => inner.deleteTree(prefix),
    copyTree: (srcPrefix, destPrefix) => inner.copyTree(srcPrefix, destPrefix),
  };

  return {
    storage,
    writes,
    deletes,
    resetCounts: () => {
      writes.length = 0;
      deletes.length = 0;
    },
  };
}

describe('Delta Save Sync & mtimeSeq Preservation', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn();
    }
  });

  it('preserves caller-provided PlayerFileRecord.mtimeSeq in VFS, returned snapshot DTO, save.json, and reload', async () => {
    const storage = new InMemoryStorage();
    const service = createWorkspaceService(storage);

    const created = await service.createSave({ name: 'mtime-test', viewport: VIEWPORT });
    const saveId = created.activeSaveId!;

    const firstSave = await service.save({
      playerFiles: [
        { path: 'docs/memo.md', content: '# Memo\n', mtimeSeq: 5 },
        { path: 'src/main.c', content: 'int main(void) { return 1; }\n', mtimeSeq: 10 },
        { path: 'src/hal.c', content: 'void hal_init(void) {}\n', mtimeSeq: 25 },
      ],
      layout: created.layout,
      stageProgress: created.stageProgress,
      milestoneSnapshots: {},
    });

    expect(firstSave.playerFiles).toEqual([
      { path: 'docs/memo.md', content: '# Memo\n', mtimeSeq: 5 },
      { path: 'src/hal.c', content: 'void hal_init(void) {}\n', mtimeSeq: 25 },
      { path: 'src/main.c', content: 'int main(void) { return 1; }\n', mtimeSeq: 10 },
    ]);

    const secondSave = await service.save({
      playerFiles: [
        { path: 'docs/memo.md', content: '# Memo\n', mtimeSeq: 5 },
        { path: 'src/main.c', content: 'int main(void) { return 2; }\n', mtimeSeq: 30 },
        { path: 'src/hal.c', content: 'void hal_init(void) {}\n', mtimeSeq: 25 },
      ],
      layout: created.layout,
      stageProgress: created.stageProgress,
      milestoneSnapshots: {},
    });

    expect(secondSave.playerFiles).toEqual([
      { path: 'docs/memo.md', content: '# Memo\n', mtimeSeq: 5 },
      { path: 'src/hal.c', content: 'void hal_init(void) {}\n', mtimeSeq: 25 },
      { path: 'src/main.c', content: 'int main(void) { return 2; }\n', mtimeSeq: 30 },
    ]);

    const rawManifest = await storage.readText(`saves/${saveId}/save.json`);
    expect(rawManifest).not.toBeNull();
    const manifest = JSON.parse(rawManifest!);
    expect(manifest.domains.firmware.fileMeta).toEqual({
      'docs/memo.md': { mtimeSeq: 5 },
      'src/hal.c': { mtimeSeq: 25 },
      'src/main.c': { mtimeSeq: 30 },
    });

    const reloadedService = createWorkspaceService(storage);
    const reloaded = await reloadedService.loadSave(saveId, VIEWPORT);
    expect(reloaded.playerFiles).toEqual([
      { path: 'docs/memo.md', content: '# Memo\n', mtimeSeq: 5 },
      { path: 'src/hal.c', content: 'void hal_init(void) {}\n', mtimeSeq: 25 },
      { path: 'src/main.c', content: 'int main(void) { return 2; }\n', mtimeSeq: 30 },
    ]);
  });

  it('skips files/* and existing snapshots/* writes and deletes on layout/progress-only save', async () => {
    const inst = instrumentStorage(new InMemoryStorage());
    const service = createWorkspaceService(inst.storage);

    const created = await service.createSave({ name: 'delta-layout', viewport: VIEWPORT });
    const saveId = created.activeSaveId!;

    const playerFiles = [
      { path: 'src/main.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 5 },
      { path: 'src/hal.c', content: 'void hal_init(void) {}\n', mtimeSeq: 6 },
    ];
    const milestoneSnapshots = {
      'ch1-cert': {
        certId: 'ch1-cert',
        capturedAt: '2026-12-01T09:00:00.000Z',
        files: [
          { path: 'src/main.c', content: '// cert main', mtimeSeq: 1 },
          { path: 'src/hal.c', content: '// cert hal', mtimeSeq: 2 },
        ],
      },
    };

    await service.save({
      playerFiles,
      layout: created.layout,
      stageProgress: { '0-1': { status: 'cleared' } },
      milestoneSnapshots,
    });

    inst.resetCounts();

    await service.save({
      playerFiles,
      layout: {
        ...created.layout,
        leftSidebar: { ...created.layout.leftSidebar, isOpen: !created.layout.leftSidebar.isOpen },
      },
      stageProgress: {
        '0-1': { status: 'cleared' },
        '1-1': { status: 'cleared' },
      },
      milestoneSnapshots,
    });

    expect(inst.deletes).toEqual([]);
    expect(inst.writes).toEqual([
      `saves/${saveId}/save.json`,
      'saves/index.json',
    ]);
  });

  it('writes only the modified source file plus manifest/index when 1 of N files changes', async () => {
    const inst = instrumentStorage(new InMemoryStorage());
    const service = createWorkspaceService(inst.storage);

    const created = await service.createSave({ name: 'single-edit', viewport: VIEWPORT });
    const saveId = created.activeSaveId!;

    const initialFiles = [
      { path: 'src/main.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 10 },
      { path: 'src/hal.c', content: 'void hal_init(void) {}\n', mtimeSeq: 11 },
      { path: 'Makefile', content: 'all:\n\techo ok\n', mtimeSeq: 12 },
    ];
    const milestoneSnapshots = {
      'ch1-cert': {
        certId: 'ch1-cert',
        capturedAt: '2026-12-01T09:00:00.000Z',
        files: [{ path: 'src/main.c', content: '// cert1', mtimeSeq: 1 }],
      },
    };

    await service.save({
      playerFiles: initialFiles,
      layout: created.layout,
      stageProgress: created.stageProgress,
      milestoneSnapshots,
    });

    inst.resetCounts();

    const updatedFiles = [
      { path: 'src/main.c', content: 'int main(void) { return 42; }\n', mtimeSeq: 15 },
      { path: 'src/hal.c', content: 'void hal_init(void) {}\n', mtimeSeq: 11 },
      { path: 'Makefile', content: 'all:\n\techo ok\n', mtimeSeq: 12 },
    ];

    await service.save({
      playerFiles: updatedFiles,
      layout: created.layout,
      stageProgress: created.stageProgress,
      milestoneSnapshots,
    });

    expect(inst.deletes).toEqual([]);
    expect(inst.writes).toEqual([
      `saves/${saveId}/files/src/main.c`,
      `saves/${saveId}/save.json`,
      'saves/index.json',
    ]);
  });

  for (const backendKind of ['InMemoryStorage', 'LocalFsStorage'] as const) {
    it(`syncs file add, file delete, and new Chapter Certification snapshot delta and round-trips on ${backendKind}`, async () => {
      let inner: StorageBackend;
      if (backendKind === 'InMemoryStorage') {
        inner = new InMemoryStorage();
      } else {
        const dir = await mkdtemp(join(tmpdir(), 'chargecraft-delta-'));
        cleanups.push(() => rm(dir, { recursive: true, force: true }));
        inner = new LocalFsStorage(dir);
      }

      const inst = instrumentStorage(inner);
      const service = createWorkspaceService(inst.storage);

      const created = await service.createSave({ name: 'delta-roundtrip', viewport: VIEWPORT });
      const saveId = created.activeSaveId!;

      const layout = {
        ...createDefaultDockedWorkbenchLayout(VIEWPORT),
        activeStageId: '2-1',
      };

      const ch1Snap = {
        certId: 'ch1-cert',
        capturedAt: '2026-12-01T10:00:00.000Z',
        files: [{ path: 'src/main.c', content: '// ch1 cert', mtimeSeq: 3 }],
      };

      await service.save({
        playerFiles: [
          { path: 'docs/memo.md', content: '# Memo\n', mtimeSeq: 9 },
          { path: 'src/main.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 10 },
          { path: 'src/old.c', content: 'void legacy(void) {}\n', mtimeSeq: 11 },
        ],
        layout,
        stageProgress: { '0-1': { status: 'cleared' }, '1-1': { status: 'cleared' } },
        milestoneSnapshots: { 'ch1-cert': ch1Snap },
      });

      inst.resetCounts();

      const ch2Snap = {
        certId: 'ch2-cert',
        capturedAt: '2026-12-02T10:00:00.000Z',
        files: [
          { path: 'src/main.c', content: '// ch2 cert', mtimeSeq: 20 },
          { path: 'include/hal.h', content: '#pragma once\n', mtimeSeq: 21 },
        ],
      };

      const nextFiles = [
        { path: 'docs/memo.md', content: '# Memo\n', mtimeSeq: 9 },
        { path: 'include/hal.h', content: '#pragma once\n', mtimeSeq: 21 },
        { path: 'src/main.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 10 },
      ];
      const nextProgress = {
        '0-1': { status: 'cleared' as const },
        '1-1': { status: 'cleared' as const },
        '2-1': { status: 'cleared' as const },
      };

      await service.save({
        playerFiles: nextFiles,
        layout,
        stageProgress: nextProgress,
        milestoneSnapshots: {
          'ch1-cert': ch1Snap,
          'ch2-cert': ch2Snap,
        },
      });

      expect(inst.deletes).toEqual([`saves/${saveId}/files/src/old.c`]);
      expect(inst.writes).toEqual([
        `saves/${saveId}/files/include/hal.h`,
        `saves/${saveId}/snapshots/ch2-cert/files/include/hal.h`,
        `saves/${saveId}/snapshots/ch2-cert/files/src/main.c`,
        `saves/${saveId}/save.json`,
        'saves/index.json',
      ]);

      const reloadedService = createWorkspaceService(inner);
      const reloaded = await reloadedService.loadSave(saveId, VIEWPORT);

      expect(reloaded.playerFiles).toEqual(nextFiles);
      expect(reloaded.stageProgress).toEqual(nextProgress);
      expect(reloaded.layout.activeStageId).toBe('2-1');
      expect(reloaded.milestoneSnapshots).toEqual({
        'ch1-cert': {
          certId: 'ch1-cert',
          capturedAt: '2026-12-01T10:00:00.000Z',
          files: [{ path: 'src/main.c', content: '// ch1 cert', mtimeSeq: 1 }],
        },
        'ch2-cert': {
          certId: 'ch2-cert',
          capturedAt: '2026-12-02T10:00:00.000Z',
          files: [
            { path: 'include/hal.h', content: '#pragma once\n', mtimeSeq: 1 },
            { path: 'src/main.c', content: '// ch2 cert', mtimeSeq: 2 },
          ],
        },
      });
    });
  }
});
