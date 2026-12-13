import { describe, expect, it } from 'vitest';
import { createDefaultDockedWorkbenchLayout } from '../../src/core/persistence/DockedWorkbenchLayout';
import {
  CERT_STAGE_IDS,
  createMilestoneSnapshot,
  diffSnapshotFiles,
  isCertStageId,
  restoreSnapshotFiles,
} from '../../src/core/persistence/MilestoneSnapshots';
import { SaveDirectoryStore } from '../../src/core/persistence/SaveDirectoryStore';
import { InMemoryStorage } from '../../src/core/persistence/StorageBackend';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';

describe('MilestoneSnapshots & SaveDirectoryStore', () => {
  it('captures read-only Chapter Certification milestone snapshots, computes line diffs, and selectively restores files', async () => {
    expect(CERT_STAGE_IDS).toEqual(['ch1-cert', 'ch2-cert', 'ch3-cert', 'ch4-cert', 'ch5-cert', 'ch6-cert', 'ch7-cert', 'ch8-cert']);
    expect(isCertStageId('ch1-cert')).toBe(true);
    expect(isCertStageId('ch3-cert')).toBe(true);
    expect(isCertStageId('ch5-cert')).toBe(true);
    expect(isCertStageId('ch8-cert')).toBe(true);
    expect(isCertStageId('1-4')).toBe(false);
    expect(isCertStageId('b1')).toBe(false);
    expect(isCertStageId('ch9-cert')).toBe(false);

    const storage = new InMemoryStorage();
    const store = new SaveDirectoryStore(storage);
    const vfs = new WorkspaceVfs();
    vfs.write('include/hal.h', '#pragma once\nvoid hal_init(void);\n');
    vfs.write('src/main.c', 'int main(void) {\n  return 0;\n}\n');
    vfs.write('build/main.o', 'OBJ');

    const snapshot = createMilestoneSnapshot(
      'ch1-cert',
      vfs.getPlayerFiles(),
      '2026-11-25T00:00:00Z',
    );
    expect(snapshot.files.map((f) => f.path)).toEqual(['include/hal.h', 'src/main.c']);

    // Mutate current workspace after certification
    vfs.write('src/main.c', 'int main(void) {\n  int x = 1;\n  return x;\n}\n');
    vfs.write('include/hal.h', '#pragma once\nvoid hal_init(int mode);\n');

    await store.saveSave('default', {
      name: 'Default',
      vfs,
      layout: createDefaultDockedWorkbenchLayout({ width: 1280, height: 720 }),
      stageProgress: {
        'ch1-cert': { status: 'cleared', clearedAt: '2026-11-25T00:00:00Z', verifiedScenarioRev: 1 },
      },
      milestoneSnapshots: { 'ch1-cert': snapshot },
    });

    const loaded = await store.loadSave('default', { viewport: { width: 1280, height: 720 } });
    const loadedSnap = loaded.milestoneSnapshots['ch1-cert'];
    expect(loadedSnap).toBeDefined();

    const diffs = diffSnapshotFiles(loaded.vfs.getPlayerFiles(), loadedSnap!);
    const mainDiff = diffs.find((d) => d.path === 'src/main.c');
    expect(mainDiff?.status).toBe('modified');
    expect(mainDiff?.lines.some((l) => l.type === 'removed' && l.text.includes('int x = 1;'))).toBe(true);
    expect(mainDiff?.lines.some((l) => l.type === 'added' && l.text.includes('return 0;'))).toBe(true);

    // Selectively restore only src/main.c, leaving include/hal.h modified
    const restoredFiles = restoreSnapshotFiles(loaded.vfs.getPlayerFiles(), loadedSnap!, [
      'src/main.c',
    ]);
    expect(restoredFiles.find((f) => f.path === 'src/main.c')?.content).toBe(
      'int main(void) {\n  return 0;\n}\n',
    );
    expect(restoredFiles.find((f) => f.path === 'include/hal.h')?.content).toBe(
      '#pragma once\nvoid hal_init(int mode);\n',
    );
  });
});
