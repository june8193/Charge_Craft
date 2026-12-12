import { describe, expect, it, vi } from 'vitest';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import {
  WorkspaceCampaignSession,
  type WorkspacePersistencePort,
} from '../../src/core/session/WorkspaceCampaignSession';
import { SYSTEM_OVERLAY_FILES } from '../../src/core/starter/systemOverlay';
import type { WorkspaceSnapshotDto } from '../../src/main/ipcContract';

function createSeededPersistence(
  seededDto: WorkspaceSnapshotDto,
  bridge = createInMemoryWorkspaceBridge(),
): WorkspacePersistencePort {
  return {
    loadWorkspace: async () => seededDto,
    saveWorkspace: (payload) => bridge.saveWorkspace(payload),
    createSave: (payload) => bridge.createSave(payload),
    loadSave: (saveId, viewport) => bridge.loadSave(saveId, viewport),
  };
}

describe('WorkspaceCampaignSession', () => {
  it('owns a real WorkspaceVfs on loadWorkspace and protects read-only system overlay files', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const session = new WorkspaceCampaignSession({ persistence: bridge });

    const snapshot = await session.loadWorkspace();

    expect(snapshot.layout).not.toBeNull();
    expect(snapshot.playerFiles.some((f) => f.path === 'src/main.c')).toBe(true);
    expect(snapshot.emptyFolders).toEqual([]);
    expect(snapshot.breakpoints).toEqual([]);
    expect(snapshot.dirtyPaths.size).toBe(0);

    const overlayPath = Object.keys(SYSTEM_OVERLAY_FILES)[0]!;
    const overlayEntry = session.readFile(overlayPath);
    expect(overlayEntry).not.toBeNull();
    expect(overlayEntry?.readonly).toBe(true);

    const writeOverlayResult = session.updateFileContent(overlayPath, '/* hacked */');
    expect(writeOverlayResult.ok).toBe(false);
    expect(session.readFile(overlayPath)?.content).toBe(SYSTEM_OVERLAY_FILES[overlayPath]);

    session.dispose();
  });

  it('creates files with monotonic mtimeSeq, updates buildConfig & layout, and cancels pending debounce on structural mutation or save switch', async () => {
    vi.useFakeTimers();
    try {
      const bridge = createInMemoryWorkspaceBridge();
      const saveSpy = vi.spyOn(bridge, 'saveWorkspace');
      const session = new WorkspaceCampaignSession({
        persistence: bridge,
        saveDebounceMs: 150,
      });

      await session.loadWorkspace();
      saveSpy.mockClear();

      const createRes = session.createFile('src/driver.c');
      expect(createRes.ok).toBe(true);
      expect(saveSpy).toHaveBeenCalledTimes(1);

      let snap = session.getSnapshot();
      const mainSeq = snap.playerFiles.find((f) => f.path === 'src/main.c')!.mtimeSeq;
      const driverFile = snap.playerFiles.find((f) => f.path === 'src/driver.c')!;
      expect(driverFile.mtimeSeq).toBeGreaterThan(mainSeq);
      expect(snap.buildConfig.compileSources).toContain('src/driver.c');
      expect(snap.layout?.editor.primaryPane.tabs).toContainEqual({
        kind: 'file',
        path: 'src/driver.c',
      });
      expect(snap.dirtyPaths.size).toBe(0);

      saveSpy.mockClear();
      session.updateFileContent('src/driver.c', 'int driver_init(void) { return 1; }\n');
      snap = session.getSnapshot();
      expect(snap.dirtyPaths.has('src/driver.c')).toBe(true);
      expect(snap.playerFiles.find((f) => f.path === 'src/driver.c')!.mtimeSeq).toBeGreaterThan(
        driverFile.mtimeSeq,
      );
      expect(saveSpy).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(150);
      expect(saveSpy).toHaveBeenCalledTimes(1);
      expect(session.getSnapshot().dirtyPaths.size).toBe(0);

      // Pending debounce is cancelled & flushed immediately on structural mutation
      saveSpy.mockClear();
      session.updateFileContent('src/driver.c', 'int driver_init(void) { return 2; }\n');
      expect(session.getSnapshot().dirtyPaths.has('src/driver.c')).toBe(true);
      expect(saveSpy).not.toHaveBeenCalled();

      const createHeaderRes = session.createFile('include/driver.h');
      expect(createHeaderRes.ok).toBe(true);
      expect(saveSpy).toHaveBeenCalledTimes(1);
      expect(saveSpy.mock.calls[0]![0].playerFiles.find((f) => f.path === 'src/driver.c')?.content).toBe(
        'int driver_init(void) { return 2; }\n',
      );

      await vi.advanceTimersByTimeAsync(200);
      expect(saveSpy).toHaveBeenCalledTimes(1);

      // Pending debounce is flushed before switching saves
      saveSpy.mockClear();
      session.updateFileContent('src/driver.c', 'int driver_init(void) { return 3; }\n');
      expect(saveSpy).not.toHaveBeenCalled();
      const firstSaveId = session.getSnapshot().activeSaveId!;

      await session.createSave({ name: 'Second Save' });
      expect(saveSpy).toHaveBeenCalledTimes(1);
      expect(saveSpy.mock.calls[0]![0].playerFiles.find((f) => f.path === 'src/driver.c')?.content).toBe(
        'int driver_init(void) { return 3; }\n',
      );
      expect(session.getSnapshot().activeSaveName).toBe('Second Save');
      expect(session.getSnapshot().playerFiles.some((f) => f.path === 'src/driver.c')).toBe(false);

      await vi.advanceTimersByTimeAsync(200);
      expect(saveSpy).toHaveBeenCalledTimes(1);

      // Reloading first save preserves flushed edit
      await session.loadSave(firstSaveId);
      expect(session.readFile('src/driver.c')?.content).toBe(
        'int driver_init(void) { return 3; }\n',
      );

      session.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it('atomically renames and moves files/folders across VFS mtimeSeq, buildConfig, layout tabs, and breakpoints', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const saveSpy = vi.spyOn(bridge, 'saveWorkspace');
    const session = new WorkspaceCampaignSession({ persistence: bridge });
    await session.loadWorkspace();

    expect(session.createFile('src/drivers/adc.c').ok).toBe(true);
    expect(session.createFile('src/drivers/pwm.c').ok).toBe(true);
    expect(session.createFolder('src/target').ok).toBe(true);
    session.toggleBreakpoint('src/drivers/adc.c', 12);
    session.toggleBreakpoint('src/drivers/pwm.c', 7);
    session.toggleBreakpoint('src/main.c', 3);

    const beforeAdcSeq = session.readFile('src/drivers/adc.c')!.mtimeSeq;
    const beforePwmSeq = session.readFile('src/drivers/pwm.c')!.mtimeSeq;
    const maxBeforeSeq = Math.max(beforeAdcSeq, beforePwmSeq);

    // Protected path rename is blocked
    expect(session.renameFile('src/main.c', 'src/app.c').ok).toBe(false);
    expect(session.renameFolder('src', 'source').ok).toBe(false);

    // Single file rename
    saveSpy.mockClear();
    const renameFileRes = session.renameFile('src/drivers/adc.c', 'src/drivers/adc_hal.c');
    expect(renameFileRes.ok).toBe(true);
    expect(saveSpy).toHaveBeenCalledTimes(1);

    let snap = session.getSnapshot();
    expect(session.readFile('src/drivers/adc.c')).toBeNull();
    expect(session.readFile('src/drivers/adc_hal.c')!.mtimeSeq).toBeGreaterThan(maxBeforeSeq);
    expect(snap.buildConfig.compileSources).toContain('src/drivers/adc_hal.c');
    expect(snap.buildConfig.compileSources).not.toContain('src/drivers/adc.c');
    expect(snap.layout?.editor.primaryPane.tabs).toContainEqual({
      kind: 'file',
      path: 'src/drivers/adc_hal.c',
    });
    expect(snap.breakpoints).toEqual([
      { file: 'src/drivers/adc_hal.c', line: 12 },
      { file: 'src/drivers/pwm.c', line: 7 },
      { file: 'src/main.c', line: 3 },
    ]);

    // Folder rename (batch)
    const seqAfterFileRename = session.readFile('src/drivers/adc_hal.c')!.mtimeSeq;
    const renameFolderRes = session.renameFolder('src/drivers', 'hal');
    expect(renameFolderRes.ok).toBe(true);

    snap = session.getSnapshot();
    expect(session.readFile('src/hal/adc_hal.c')!.mtimeSeq).toBeGreaterThan(seqAfterFileRename);
    expect(session.readFile('src/hal/pwm.c')!.mtimeSeq).toBeGreaterThan(seqAfterFileRename);
    expect(snap.buildConfig.compileSources).toEqual(
      expect.arrayContaining(['src/main.c', 'src/hal/adc_hal.c', 'src/hal/pwm.c']),
    );
    expect(snap.buildConfig.compileSources).not.toContain('src/drivers/pwm.c');
    expect(snap.breakpoints).toEqual([
      { file: 'src/hal/adc_hal.c', line: 12 },
      { file: 'src/hal/pwm.c', line: 7 },
      { file: 'src/main.c', line: 3 },
    ]);

    // Folder move into src/target (batch)
    const seqBeforeMove = session.readFile('src/hal/pwm.c')!.mtimeSeq;
    const moveRes = session.moveExplorerItem('folder', 'src/hal', 'src/target');
    expect(moveRes.ok).toBe(true);

    snap = session.getSnapshot();
    expect(session.readFile('src/target/hal/adc_hal.c')!.mtimeSeq).toBeGreaterThan(seqBeforeMove);
    expect(session.readFile('src/target/hal/pwm.c')!.mtimeSeq).toBeGreaterThan(seqBeforeMove);
    expect(snap.emptyFolders).not.toContain('src/target');
    expect(snap.breakpoints).toEqual([
      { file: 'src/target/hal/adc_hal.c', line: 12 },
      { file: 'src/target/hal/pwm.c', line: 7 },
      { file: 'src/main.c', line: 3 },
    ]);

    session.dispose();
  });

  it('guards protected/last-file deletions and cleans up buildConfig, tabs, breakpoints, dirtyPaths, and emptyFolders', async () => {
    vi.useFakeTimers();
    try {
      const bridge = createInMemoryWorkspaceBridge();
      const saveSpy = vi.spyOn(bridge, 'saveWorkspace');
      const session = new WorkspaceCampaignSession({
        persistence: bridge,
        saveDebounceMs: 150,
      });
      await session.loadWorkspace();

      // Protected paths cannot be deleted
      expect(session.deleteFile('src/main.c').ok).toBe(false);
      expect(session.deleteFolder('src').ok).toBe(false);
      expect(session.deleteFolder('include').ok).toBe(false);

      // Create files & empty folder, add breakpoints & dirty edit
      expect(session.createFile('src/temp.c').ok).toBe(true);
      expect(session.createFile('src/sub/a.c').ok).toBe(true);
      expect(session.createFolder('src/sub/empty').ok).toBe(true);
      session.toggleBreakpoint('src/temp.c', 4);
      session.toggleBreakpoint('src/sub/a.c', 9);
      session.toggleBreakpoint('src/main.c', 2);

      session.updateFileContent('src/temp.c', 'int temp(void) { return 0; }\n');
      expect(session.getSnapshot().dirtyPaths.has('src/temp.c')).toBe(true);

      saveSpy.mockClear();
      const delFileRes = session.deleteFile('src/temp.c');
      expect(delFileRes.ok).toBe(true);
      expect(saveSpy).toHaveBeenCalledTimes(1);

      let snap = session.getSnapshot();
      expect(session.readFile('src/temp.c')).toBeNull();
      expect(snap.buildConfig.compileSources).not.toContain('src/temp.c');
      expect(snap.layout?.editor.primaryPane.tabs).not.toContainEqual({
        kind: 'file',
        path: 'src/temp.c',
      });
      expect(snap.breakpoints).toEqual([
        { file: 'src/sub/a.c', line: 9 },
        { file: 'src/main.c', line: 2 },
      ]);
      expect(snap.dirtyPaths.has('src/temp.c')).toBe(false);

      // Pending debounce was cancelled
      await vi.advanceTimersByTimeAsync(200);
      expect(saveSpy).toHaveBeenCalledTimes(1);

      // Folder delete cleans nested files + emptyFolders + breakpoints + tabs + buildConfig
      saveSpy.mockClear();
      const delFolderRes = session.deleteFolder('src/sub');
      expect(delFolderRes.ok).toBe(true);
      expect(saveSpy).toHaveBeenCalledTimes(1);

      snap = session.getSnapshot();
      expect(session.readFile('src/sub/a.c')).toBeNull();
      expect(snap.emptyFolders).toEqual([]);
      expect(snap.buildConfig.compileSources).toEqual(['src/main.c']);
      expect(snap.breakpoints).toEqual([{ file: 'src/main.c', line: 2 }]);
      expect(snap.layout?.editor.primaryPane.tabs).not.toContainEqual({
        kind: 'file',
        path: 'src/sub/a.c',
      });

      session.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it('prevents deleting the last remaining player file via deleteFile or deleteFolder', async () => {
    const baseBridge = createInMemoryWorkspaceBridge();
    const initial = await baseBridge.loadWorkspace({ width: 1280, height: 720 });
    const singleFileDto = {
      ...initial,
      hasSavedWorkspace: true,
      playerFiles: [{ path: 'src/custom/only.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 1 }],
    };
    const singleFilePersistence = createSeededPersistence(singleFileDto);

    const session = new WorkspaceCampaignSession({ persistence: singleFilePersistence });
    await session.loadWorkspace();

    expect(session.deleteFile('src/custom/only.c').ok).toBe(false);
    expect(session.deleteFolder('src/custom').ok).toBe(false);
    expect(session.readFile('src/custom/only.c')).not.toBeNull();

    session.dispose();
  });

  it('restores milestone snapshots through WorkspaceVfs with monotonic mtimeSeq, updates buildConfig, and flushes immediately', async () => {
    vi.useFakeTimers();
    try {
      const bridge = createInMemoryWorkspaceBridge();
      const initial = await bridge.loadWorkspace({ width: 1280, height: 720 });
      const seededDto = {
        ...initial,
        hasSavedWorkspace: true,
        milestoneSnapshots: {
          'ch1-cert': {
            certId: 'ch1-cert',
            capturedAt: '2026-01-01T00:00:00.000Z',
            files: [
              { path: 'src/main.c', content: 'int main(void) { return 42; }\n', mtimeSeq: 2 },
              { path: 'src/hal/adc.c', content: 'int adc_read(void) { return 7; }\n', mtimeSeq: 3 },
            ],
          },
        },
      };
      const saveSpy = vi.spyOn(bridge, 'saveWorkspace');
      const persistence = createSeededPersistence(seededDto, bridge);

      const session = new WorkspaceCampaignSession({
        persistence,
        saveDebounceMs: 150,
      });
      await session.loadWorkspace();
      saveSpy.mockClear();

      // Create a pending debounced edit and an empty folder that will be occupied by restored file
      expect(session.createFolder('src/hal').ok).toBe(true);
      session.updateFileContent('src/main.c', 'int main(void) { return 999; }\n');
      const seqBeforeRestore = session.readFile('src/main.c')!.mtimeSeq;
      expect(session.getSnapshot().dirtyPaths.has('src/main.c')).toBe(true);
      expect(saveSpy).not.toHaveBeenCalled();

      // Missing snapshot returns error
      expect(session.restoreMilestoneSnapshot('non-existent').ok).toBe(false);

      // Restore ch1-cert snapshot
      const restoreRes = session.restoreMilestoneSnapshot('ch1-cert');
      expect(restoreRes.ok).toBe(true);
      expect(saveSpy).toHaveBeenCalledTimes(1);

      const snap = session.getSnapshot();
      const restoredMain = session.readFile('src/main.c')!;
      const restoredAdc = session.readFile('src/hal/adc.c')!;
      expect(restoredMain.content).toBe('int main(void) { return 42; }\n');
      expect(restoredMain.mtimeSeq).toBeGreaterThan(seqBeforeRestore);
      expect(restoredAdc.content).toBe('int adc_read(void) { return 7; }\n');
      expect(restoredAdc.mtimeSeq).toBeGreaterThan(seqBeforeRestore);
      expect(snap.buildConfig.compileSources).toContain('src/hal/adc.c');
      expect(snap.emptyFolders).not.toContain('src/hal');
      expect(snap.dirtyPaths.size).toBe(0);

      // Pending debounce was cancelled
      await vi.advanceTimersByTimeAsync(200);
      expect(saveSpy).toHaveBeenCalledTimes(1);

      // Selective restore only overwrites selectedPaths
      session.updateFileContent('src/main.c', 'int main(void) { return 111; }\n');
      session.updateFileContent('src/hal/adc.c', 'int adc_read(void) { return 222; }\n');
      expect(session.restoreMilestoneSnapshot('ch1-cert', ['src/hal/adc.c']).ok).toBe(true);
      expect(session.readFile('src/hal/adc.c')!.content).toBe('int adc_read(void) { return 7; }\n');
      expect(session.readFile('src/main.c')!.content).toBe('int main(void) { return 111; }\n');

      session.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it('moves a single file and manages session empty folders without conflicting with nested files', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const session = new WorkspaceCampaignSession({ persistence: bridge });
    await session.loadWorkspace();

    expect(session.createFile('src/util.c').ok).toBe(true);
    expect(session.createFolder('src/helpers').ok).toBe(true);
    session.toggleBreakpoint('src/util.c', 15);

    const moveRes = session.moveExplorerItem('file', 'src/util.c', 'src/helpers');
    expect(moveRes.ok).toBe(true);
    if (moveRes.ok) {
      expect(moveRes.newPath).toBe('src/helpers/util.c');
      expect(moveRes.changed).toBe(true);
    }

    const snap = session.getSnapshot();
    expect(session.readFile('src/util.c')).toBeNull();
    expect(session.readFile('src/helpers/util.c')).not.toBeNull();
    expect(snap.emptyFolders).not.toContain('src/helpers');
    expect(snap.buildConfig.compileSources).toContain('src/helpers/util.c');
    expect(snap.buildConfig.compileSources).not.toContain('src/util.c');
    expect(snap.breakpoints).toEqual([{ file: 'src/helpers/util.c', line: 15 }]);
    expect(snap.layout?.editor.primaryPane.tabs).toContainEqual({
      kind: 'file',
      path: 'src/helpers/util.c',
    });

    session.dispose();
  });
});
