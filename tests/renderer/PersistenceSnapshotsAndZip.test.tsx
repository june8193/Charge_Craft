// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { InMemoryStorage } from '../../src/core/persistence/StorageBackend';
import { createDefaultDockedWorkbenchLayout } from '../../src/core/persistence/DockedWorkbenchLayout';
import {
  createMilestoneSnapshot,
  diffSnapshotFiles,
  restoreSnapshotFiles,
} from '../../src/core/persistence/MilestoneSnapshots';
import { exportSaveV4Zip, importSaveV4Zip } from '../../src/core/persistence/ZipArchive';
import { SaveDirectoryStore } from '../../src/core/persistence/SaveDirectoryStore';
import { CURRENT_SCHEMA_VERSION, DEFAULT_SAVE_ID, type SaveManifestV5 } from '../../src/core/persistence/SaveSchema';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { createInMemoryWorkspaceBridge, createWorkspaceService } from '../../src/main/workspaceService';
import type { WorkspaceBridgeApi } from '../../src/main/ipcContract';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';

function createPersistentBridge(storage: InMemoryStorage): WorkspaceBridgeApi {
  return createInMemoryWorkspaceBridge({ storage });
}

describe('Milestone Snapshots Diff/Restore & .zip Backup UI', () => {
  it('displays captured Chapter Certification snapshot diff and selectively restores a file', async () => {
    const storage = new InMemoryStorage();
    const service = createWorkspaceService(storage);
    const vfs = new WorkspaceVfs();
    vfs.write('include/hal.h', '#pragma once\nvoid hal_init(void);\n');
    vfs.write('src/main.c', 'int main(void) {\n  return 0;\n}\n');

    const snapshot = createMilestoneSnapshot(
      'ch1-cert',
      vfs.getPlayerFiles(),
      '2026-11-25T00:00:00Z',
    );

    // Modify src/main.c after certification
    vfs.write('src/main.c', 'int main(void) {\n  int broken = 1;\n  return broken;\n}\n');
    vfs.write('include/hal.h', '#pragma once\nvoid hal_init(int v);\n');

    const layout = createDefaultDockedWorkbenchLayout({ width: 1280, height: 720 });
    layout.activeMode = 'tech_tree';

    await service.save({
      playerFiles: vfs.getPlayerFiles(),
      layout,
      stageProgress: {
        '1-1': { status: 'cleared', verifiedScenarioRev: 1 },
        '1-2': { status: 'cleared', verifiedScenarioRev: 1 },
        '1-3': { status: 'cleared', verifiedScenarioRev: 1 },
        '1-4': { status: 'cleared', verifiedScenarioRev: 1 },
        'ch1-cert': { status: 'cleared', clearedAt: '2026-11-25T00:00:00Z', verifiedScenarioRev: 1 },
      },
      milestoneSnapshots: { 'ch1-cert': snapshot },
    });

    const bridge = createPersistentBridge(storage);
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('milestone-snapshots-panel')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('snapshot-item-ch1-cert'));

    await waitFor(() => {
      expect(screen.getByTestId('snapshot-diff-viewer')).toBeInTheDocument();
    });
    expect(screen.getByTestId('snapshot-diff-viewer')).toHaveTextContent('int broken = 1;');
    expect(screen.getByTestId('snapshot-diff-viewer')).toHaveTextContent('return 0;');

    // Selectively restore only src/main.c
    fireEvent.click(screen.getByTestId('snapshot-restore-file-src/main.c'));

    await waitFor(async () => {
      const reloaded = await bridge.loadWorkspace({ width: 1280, height: 720 });
      expect(reloaded.playerFiles.find((f) => f.path === 'src/main.c')?.content).toBe(
        'int main(void) {\n  return 0;\n}\n',
      );
      expect(reloaded.playerFiles.find((f) => f.path === 'include/hal.h')?.content).toBe(
        '#pragma once\nvoid hal_init(int v);\n',
      );
    });
  });

  it('exports a .zip backup and imports a .zip backup via UI controls', async () => {
    const storage = new InMemoryStorage();
    const service = createWorkspaceService(storage);
    const vfs = new WorkspaceVfs();
    vfs.write('src/main.c', 'int main(void) { return 1; }\n');

    const layout = createDefaultDockedWorkbenchLayout({ width: 1280, height: 720 });
    layout.activeMode = 'tech_tree';

    await service.save({
      playerFiles: vfs.getPlayerFiles(),
      layout,
      stageProgress: { '1-1': { status: 'cleared', verifiedScenarioRev: 1 } },
      milestoneSnapshots: {},
    });

    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    const createObjectUrlMock = vi.fn().mockReturnValue('blob:chargecraft-backup');
    const revokeObjectUrlMock = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectUrlMock, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectUrlMock, configurable: true });

    const bridge = createPersistentBridge(storage);
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('backup-export-zip-btn')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('backup-export-zip-btn'));
    await waitFor(() => {
      expect(createObjectUrlMock).toHaveBeenCalledTimes(1);
    });

    // Prepare an external .zip backup to import
    const importVfs = new WorkspaceVfs();
    importVfs.write('include/imported.h', '#pragma once\n');
    importVfs.write('src/main.c', 'int main(void) { return 99; }\n');
    importVfs.write('Makefile', 'all:\n');
    const zipBytes = exportSaveV4Zip({
      manifest: {
        id: 'imported-1',
        name: 'Imported 1',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
        activeStageId: layout.activeStageId ?? '1-1',
        stageProgress: {
          '1-1': { status: 'cleared', verifiedScenarioRev: 1 },
          '1-2': { status: 'cleared', verifiedScenarioRev: 1 },
        },
        workbenchLayout: layout,
        domains: { firmware: { schemaVersion: 1 } },
      },
      playerFiles: importVfs.getPlayerFiles(),
    });
    const file = new File([new Uint8Array(zipBytes)], 'backup.zip', { type: 'application/zip' });
    Object.defineProperty(file, 'arrayBuffer', {
      value: async () => zipBytes.buffer.slice(zipBytes.byteOffset, zipBytes.byteOffset + zipBytes.byteLength),
    });

    const input = screen.getByTestId('backup-import-zip-input') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file] } });

    // Confirmation modal opens as native <dialog> with autofocus on safe Cancel
    await waitFor(() => {
      expect(screen.getByTestId('zip-import-confirm-modal')).toBeInTheDocument();
    });
    const zipModal = screen.getByTestId('zip-import-confirm-modal');
    expect(zipModal.tagName).toBe('DIALOG');
    expect(zipModal).not.toHaveAttribute('role');
    expect(zipModal).not.toHaveAttribute('aria-modal');
    expect(zipModal).toHaveAccessibleName('ZIP 가져오기 확인');
    expect(screen.getByTestId('zip-import-overwrite-btn')).toBeInTheDocument();
    expect(screen.getByTestId('zip-import-new-save-btn')).toBeInTheDocument();
    expect(screen.getByTestId('zip-import-cancel-btn')).toHaveAttribute('autofocus');

    // Cancel closes modal without modifying workspace
    fireEvent.click(screen.getByTestId('zip-import-cancel-btn'));
    expect(screen.queryByTestId('zip-import-confirm-modal')).not.toBeInTheDocument();
    const unchanged = await bridge.loadWorkspace({ width: 1280, height: 720 });
    expect(unchanged.playerFiles.find((f) => f.path === 'src/main.c')?.content).toBe(
      'int main(void) { return 1; }\n',
    );

    // Re-select and choose Overwrite
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => {
      expect(screen.getByTestId('zip-import-confirm-modal')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('zip-import-overwrite-btn'));

    await waitFor(async () => {
      const reloaded = await bridge.loadWorkspace({ width: 1280, height: 720 });
      expect(reloaded.playerFiles.find((f) => f.path === 'src/main.c')?.content).toBe(
        'int main(void) { return 99; }\n',
      );
      expect(reloaded.playerFiles.find((f) => f.path === 'include/imported.h')?.content).toBe(
        '#pragma once\n',
      );
      expect(reloaded.stageProgress['1-2']?.status).toBe('cleared');
    });

    // Import another ZIP as a new save -> creates and activates new save in Tech Tree
    const newSaveVfs = new WorkspaceVfs();
    newSaveVfs.write('src/main.c', 'int main(void) { return 202; }\n');
    const newSaveZipBytes = exportSaveV4Zip({
      manifest: {
        id: 'imported-2',
        name: 'Imported 2',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
        activeStageId: '2-1',
        stageProgress: {
          '1-1': { status: 'cleared', verifiedScenarioRev: 1 },
          '1-2': { status: 'cleared', verifiedScenarioRev: 1 },
          '1-3': { status: 'cleared', verifiedScenarioRev: 1 },
        },
        workbenchLayout: { ...layout, activeStageId: '2-1' },
        domains: { firmware: { schemaVersion: 1 } },
      },
      playerFiles: newSaveVfs.getPlayerFiles(),
    });
    const newSaveFile = new File([new Uint8Array(newSaveZipBytes)], 'new-save.zip', {
      type: 'application/zip',
    });
    Object.defineProperty(newSaveFile, 'arrayBuffer', {
      value: async () =>
        newSaveZipBytes.buffer.slice(
          newSaveZipBytes.byteOffset,
          newSaveZipBytes.byteOffset + newSaveZipBytes.byteLength,
        ),
    });

    fireEvent.change(input, { target: { files: [newSaveFile] } });
    await waitFor(() => {
      expect(screen.getByTestId('zip-import-confirm-modal')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('zip-import-new-save-btn'));

    await waitFor(async () => {
      const listed = await bridge.listSaves!();
      expect(listed.saves).toHaveLength(2);
      const current = await bridge.loadWorkspace({ width: 1280, height: 720 });
      expect(current.playerFiles.find((f) => f.path === 'src/main.c')?.content).toBe(
        'int main(void) { return 202; }\n',
      );
    });
    expect(screen.getByTestId('tech-tree-overlay')).toBeInTheDocument();

    // Reject future_version ZIP safely
    const { createZipArchive } = await import('../../src/core/persistence/ZipArchive');
    const enc = new TextEncoder();
    const futureZip = createZipArchive([
      { path: 'files/src/main.c', data: enc.encode('int main(void) { return 0; }\n') },
      {
        path: '.chargecraft/save.json',
        data: enc.encode(JSON.stringify({ schemaVersion: 99, id: 'future', name: 'Future' })),
      },
    ]);
    const futureFile = new File([new Uint8Array(futureZip)], 'future.zip', {
      type: 'application/zip',
    });
    Object.defineProperty(futureFile, 'arrayBuffer', {
      value: async () =>
        futureZip.buffer.slice(futureZip.byteOffset, futureZip.byteOffset + futureZip.byteLength),
    });
    fireEvent.change(input, { target: { files: [futureFile] } });
    await waitFor(() => {
      expect(screen.getByTestId('zip-import-confirm-modal')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('zip-import-new-save-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('backup-zip-status')).toHaveTextContent(/실패|future|schemaVersion/i);
    });
    const listedAfterReject = await bridge.listSaves!();
    expect(listedAfterReject.saves).toHaveLength(2);

    // Reject corrupt ZIP in overwrite mode without mutating active save
    const corruptBytes = new Uint8Array([0x01, 0x02, 0x03, 0x04]);
    const corruptFile = new File([corruptBytes], 'corrupt.zip', { type: 'application/zip' });
    Object.defineProperty(corruptFile, 'arrayBuffer', {
      value: async () =>
        corruptBytes.buffer.slice(
          corruptBytes.byteOffset,
          corruptBytes.byteOffset + corruptBytes.byteLength,
        ),
    });
    fireEvent.change(input, { target: { files: [corruptFile] } });
    await waitFor(() => {
      expect(screen.getByTestId('zip-import-confirm-modal')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('zip-import-overwrite-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('backup-zip-status')).toHaveTextContent(/백업 가져오기 실패/);
    });
    expect(screen.queryByTestId('zip-import-confirm-modal')).not.toBeInTheDocument();
    const intactAfterCorrupt = await bridge.loadWorkspace({ width: 1280, height: 720 });
    expect(intactAfterCorrupt.playerFiles.find((f) => f.path === 'src/main.c')?.content).toBe(
      'int main(void) { return 202; }\n',
    );

    Object.defineProperty(URL, 'createObjectURL', {
      value: originalCreateObjectUrl,
      configurable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: originalRevokeObjectUrl,
      configurable: true,
    });
  }, 15000);

  it('flushes pending unsaved edits and exports V4 ZIP via bridge.exportSaveZip preserving createdAt, files/, snapshots/, circuits/, and domains.hardware', async () => {
    const storage = new InMemoryStorage();
    const saveStore = new SaveDirectoryStore(storage);
    const layout = createDefaultDockedWorkbenchLayout({ width: 1280, height: 720 });
    layout.activeMode = 'tech_tree';

    const originalCreatedAt = '2026-01-15T10:20:30.000Z';
    const hardwareDomain = {
      schemaVersion: 1 as const,
      boardCircuitPath: 'circuits/board.json',
      stageCircuits: { '1-1': { path: 'circuits/stage-1-1.json', rev: 1 } },
    };

    const initialManifest: SaveManifestV5 = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      id: 'save-alpha',
      name: 'Alpha Campaign',
      createdAt: originalCreatedAt,
      updatedAt: originalCreatedAt,
      activeStageId: '1-1',
      stageProgress: {
        '0-1': { status: 'cleared', verifiedScenarioRev: 1 },
        'ch1-cert': { status: 'cleared', clearedAt: '2026-01-15T11:00:00.000Z', verifiedScenarioRev: 1 },
      },
      milestoneSnapshots: {
        'ch1-cert': {
          certId: 'ch1-cert',
          capturedAt: '2026-01-15T11:00:00.000Z',
          filesPath: 'snapshots/ch1-cert/files',
        },
      },
      workbenchLayout: layout,
      domains: {
        firmware: {
          schemaVersion: 1,
          fileMeta: { 'src/main.c': { mtimeSeq: 1 } },
        },
        hardware: hardwareDomain,
      },
    };

    await storage.writeTextAtomic(
      'saves/index.json',
      JSON.stringify({
        schemaVersion: CURRENT_SCHEMA_VERSION,
        lastActiveSaveId: 'save-alpha',
        saves: {
          'save-alpha': {
            id: 'save-alpha',
            name: 'Alpha Campaign',
            createdAt: originalCreatedAt,
            updatedAt: originalCreatedAt,
            activeStageId: '1-1',
            clearedCount: 2,
            totalStages: 20,
            latestCertId: 'ch1-cert',
          },
        },
      }),
    );
    await storage.writeTextAtomic('saves/save-alpha/save.json', JSON.stringify(initialManifest));
    await storage.writeTextAtomic(
      'saves/save-alpha/files/src/main.c',
      'int main(void) { return 7; }\n',
    );
    await storage.writeTextAtomic(
      'saves/save-alpha/snapshots/ch1-cert/files/src/main.c',
      'int main(void) { return 1; }\n',
    );
    await storage.writeTextAtomic('saves/save-alpha/circuits/board.json', '{"board":"evse-v1"}');
    // Ensure SaveDirectoryStore can load it cleanly
    await saveStore.loadSave('save-alpha', { viewport: { width: 1280, height: 720 } });

    const service = createWorkspaceService(storage);
    const callOrder: string[] = [];
    const saveWorkspaceSpy = vi.fn(async (payload) => {
      callOrder.push('saveWorkspace');
      return service.save(payload);
    });
    const exportSaveZipSpy = vi.fn(async (saveId?: string) => {
      callOrder.push('exportSaveZip');
      return service.exportSaveZip(saveId);
    });

    const bridge = createInMemoryWorkspaceBridge({
      storage,
      overrides: {
        saveWorkspace: saveWorkspaceSpy,
        exportSaveZip: exportSaveZipSpy,
      },
    });

    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    let capturedBlob: Blob | null = null;
    const createObjectUrlMock = vi.fn((blob: Blob) => {
      capturedBlob = blob;
      return 'blob:chargecraft-v4-export';
    });
    const revokeObjectUrlMock = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectUrlMock, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectUrlMock, configurable: true });

    try {
      render(<WorkbenchShell bridge={bridge} />);

      await waitFor(() => {
        expect(screen.getByTestId('backup-export-zip-btn')).toBeInTheDocument();
      });

      // Trigger a debounced save via window resize so saveTimerRef is pending
      fireEvent(window, new Event('resize'));
      callOrder.length = 0;

      fireEvent.click(screen.getByTestId('backup-export-zip-btn'));

      await waitFor(() => {
        expect(screen.getByTestId('backup-zip-status')).toHaveTextContent('.zip 백업 내보내기 완료');
      });

      expect(saveWorkspaceSpy).toHaveBeenCalledTimes(1);
      expect(exportSaveZipSpy).toHaveBeenCalledWith('save-alpha');
      expect(callOrder).toEqual(['saveWorkspace', 'exportSaveZip']);
      expect(capturedBlob).not.toBeNull();

      const exportedResult = await exportSaveZipSpy.mock.results[0]!.value;
      const exportedBytes = exportedResult.zipBytes;
      const imported = await importSaveV4Zip(exportedBytes, {
        viewport: { width: 1280, height: 720 },
        saveId: 'verify-roundtrip',
      });

      expect(imported.manifest.createdAt).toBe(originalCreatedAt);
      expect(imported.manifest.domains.hardware).toEqual(hardwareDomain);
      expect(imported.circuitFiles).toEqual({ 'board.json': '{"board":"evse-v1"}' });
      expect(imported.playerFiles.find((f) => f.path === 'src/main.c')?.content).toBe(
        'int main(void) { return 7; }\n',
      );
      expect(imported.snapshotFiles['ch1-cert']?.[0]?.content).toBe(
        'int main(void) { return 1; }\n',
      );
    } finally {
      Object.defineProperty(URL, 'createObjectURL', {
        value: originalCreateObjectUrl,
        configurable: true,
      });
      Object.defineProperty(URL, 'revokeObjectURL', {
        value: originalRevokeObjectUrl,
        configurable: true,
      });
    }
  });

  it('surfaces TechTree ZIP export/import errors without falling back to legacy importDockedWorkspaceZip when bridge V4 ZIP methods reject', async () => {
    const storage = new InMemoryStorage();
    const service = createWorkspaceService(storage);
    const layout = createDefaultDockedWorkbenchLayout({ width: 1280, height: 720 });
    layout.activeMode = 'tech_tree';

    const vfs = new WorkspaceVfs();
    vfs.write('src/main.c', 'int main(void) { return 11; }\n');
    await service.save({
      playerFiles: vfs.getPlayerFiles(),
      layout,
      stageProgress: { '0-1': { status: 'cleared', verifiedScenarioRev: 1 } },
      milestoneSnapshots: {},
    });

    const bridgeWithFailingV4Zip = createInMemoryWorkspaceBridge({
      storage,
      overrides: {
        exportSaveZip: async () => {
          throw new Error('ZIP export failed in test');
        },
        importSaveZip: async () => {
          throw new Error('ZIP import failed in test');
        },
      },
    });

    render(<WorkbenchShell bridge={bridgeWithFailingV4Zip} />);

    await waitFor(() => {
      expect(screen.getByTestId('backup-export-zip-btn')).toBeInTheDocument();
    });

    // Export without bridge.exportSaveZip shows error status
    fireEvent.click(screen.getByTestId('backup-export-zip-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('backup-zip-status')).toHaveTextContent(/백업 내보내기 실패/);
    });

    // Import without bridge.importSaveZip does NOT fall back to legacy ZIP import
    const importVfs = new WorkspaceVfs();
    importVfs.write('src/main.c', 'int main(void) { return 999; }\n');
    const zipBytes = exportSaveV4Zip({
      manifest: {
        id: 'legacy-check',
        name: 'Legacy Check',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
        activeStageId: layout.activeStageId ?? '1-1',
        stageProgress: { '1-1': { status: 'cleared', verifiedScenarioRev: 1 } },
        workbenchLayout: layout,
        domains: { firmware: { schemaVersion: 1 } },
      },
      playerFiles: importVfs.getPlayerFiles(),
    });
    const file = new File([new Uint8Array(zipBytes)], 'legacy.zip', { type: 'application/zip' });
    Object.defineProperty(file, 'arrayBuffer', {
      value: async () =>
        zipBytes.buffer.slice(zipBytes.byteOffset, zipBytes.byteOffset + zipBytes.byteLength),
    });

    const input = screen.getByTestId('backup-import-zip-input') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => {
      expect(screen.getByTestId('zip-import-confirm-modal')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('zip-import-overwrite-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('backup-zip-status')).toHaveTextContent(/백업 가져오기 실패/);
    });

    const loaded = await service.load({ width: 1280, height: 720 });
    expect(loaded.playerFiles.find((f) => f.path === 'src/main.c')?.content).toBe(
      'int main(void) { return 11; }\n',
    );
  });

  it('excludes docs/ files from milestone snapshot capture, diff, and full restore', async () => {
    const storage = new InMemoryStorage();
    const saveStore = new SaveDirectoryStore(storage);
    const vfs = new WorkspaceVfs();
    vfs.write('src/main.c', 'int main(void) { return 0; }\n');
    vfs.write('docs/memo.md', '# Ch1 Notes\nInitial note\n');

    const snapshot = createMilestoneSnapshot(
      'ch1-cert',
      vfs.getPlayerFiles(),
      '2026-11-25T00:00:00Z',
    );
    expect(snapshot.files.some((f) => f.path.startsWith('docs/'))).toBe(false);
    expect(snapshot.files.map((f) => f.path)).toEqual(['src/main.c']);

    // Mutate both C code and docs/ after certification, and add a new docs file
    vfs.write('src/main.c', 'int main(void) { return 99; }\n');
    vfs.write('docs/memo.md', '# Ch2 Notes\nUpdated player design memo\n');
    vfs.write('docs/notes/design.md', '# Architecture\nKeep me safe!\n');

    // Even if a legacy snapshot happened to contain a docs/ entry, diff and restore must exclude docs/
    const legacySnapshotWithDocs = {
      ...snapshot,
      files: [
        ...snapshot.files,
        { path: 'docs/memo.md', content: '# Old Snapshot Memo\n', mtimeSeq: 1 },
      ],
    };
    const diffs = diffSnapshotFiles(vfs.getPlayerFiles(), legacySnapshotWithDocs);
    expect(diffs.some((d) => d.path.startsWith('docs/'))).toBe(false);

    const restoredDirect = restoreSnapshotFiles(vfs.getPlayerFiles(), legacySnapshotWithDocs);
    expect(restoredDirect.find((f) => f.path === 'src/main.c')?.content).toBe(
      'int main(void) { return 0; }\n',
    );
    expect(restoredDirect.find((f) => f.path === 'docs/memo.md')?.content).toBe(
      '# Ch2 Notes\nUpdated player design memo\n',
    );
    expect(restoredDirect.find((f) => f.path === 'docs/notes/design.md')?.content).toBe(
      '# Architecture\nKeep me safe!\n',
    );

    const layout = createDefaultDockedWorkbenchLayout({ width: 1280, height: 720 });
    layout.activeMode = 'tech_tree';

    await saveStore.saveSave(DEFAULT_SAVE_ID, {
      name: 'Default Save',
      vfs,
      layout,
      stageProgress: {
        'ch1-cert': { status: 'cleared', clearedAt: '2026-11-25T00:00:00Z', verifiedScenarioRev: 1 },
      },
      milestoneSnapshots: { 'ch1-cert': snapshot },
    });

    const bridge = createInMemoryWorkspaceBridge({ storage });
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('milestone-snapshots-panel')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('snapshot-item-ch1-cert'));
    await waitFor(() => {
      expect(screen.getByTestId('snapshot-diff-viewer')).toBeInTheDocument();
    });
    expect(screen.getByTestId('snapshot-diff-viewer')).not.toHaveTextContent('docs/memo.md');
    expect(screen.getByTestId('snapshot-diff-viewer')).not.toHaveTextContent('docs/notes/design.md');

    fireEvent.click(screen.getByTestId('snapshot-restore-all-btn'));

    await waitFor(async () => {
      const reloaded = await bridge.loadWorkspace({ width: 1280, height: 720 });
      expect(reloaded.playerFiles.find((f) => f.path === 'src/main.c')?.content).toBe(
        'int main(void) { return 0; }\n',
      );
      expect(reloaded.playerFiles.find((f) => f.path === 'docs/memo.md')?.content).toBe(
        '# Ch2 Notes\nUpdated player design memo\n',
      );
      expect(reloaded.playerFiles.find((f) => f.path === 'docs/notes/design.md')?.content).toBe(
        '# Architecture\nKeep me safe!\n',
      );
    });
  });
});
