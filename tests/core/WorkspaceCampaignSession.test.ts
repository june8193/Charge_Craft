import { describe, expect, it, vi } from 'vitest';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import {
  WorkspaceCampaignSession,
  type WorkspaceBuildPort,
  type WorkspacePersistencePort,
  type WorkspaceSimulationPort,
} from '../../src/core/session/WorkspaceCampaignSession';
import { SYSTEM_OVERLAY_FILES } from '../../src/core/starter/systemOverlay';
import type { WorkspaceSnapshotDto } from '../../src/core/session/workspaceContracts';
import { InProcessSimulationTransport, SimulationClient } from '../../src/renderer/simulation/SimulationClient';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { InMemoryStorage } from '../../src/core/persistence/StorageBackend';
import { createDefaultMakefile } from '../../src/core/build/BuildConfig';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import { buildGoldenFixtureForStage } from '../fixtures/goldenStageFixtures';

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

      // Pending debounce was cancelled and dirtyPaths clears once save resolves
      await vi.advanceTimersByTimeAsync(200);
      expect(saveSpy).toHaveBeenCalledTimes(1);
      expect(session.getSnapshot().dirtyPaths.size).toBe(0);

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

  it('atomically transitions stages: injects starter/Makefile into VFS, resets tabs only on stage change, invalidates ELF cache, and persists immediately', async () => {
    vi.useFakeTimers();
    try {
      const bridge = createInMemoryWorkspaceBridge();
      const saveSpy = vi.spyOn(bridge, 'saveWorkspace');
      const session = new WorkspaceCampaignSession({
        persistence: bridge,
        saveDebounceMs: 150,
      });
      await session.loadWorkspace();

      // Open an extra file tab and stage a debounced edit on 0-1
      expect(session.createFile('src/extra.c').ok).toBe(true);
      session.updateFileContent('src/extra.c', 'int extra(void) { return 1; }\n');
      saveSpy.mockClear();

      // Transition 0-1 -> 1-1: replaces Stage 0-1 demo main.c and injects include/bit_utils.h
      const res11 = session.selectStage('1-1');
      expect(res11.ok).toBe(true);
      expect(saveSpy).toHaveBeenCalledTimes(1);

      let snap = session.getSnapshot();
      expect(snap.activeStageId).toBe('1-1');
      expect(session.readFile('include/bit_utils.h')).not.toBeNull();
      expect(snap.layout?.editor.primaryPane.tabs).toEqual([
        { kind: 'file', path: 'include/bit_utils.h' },
      ]);
      expect(snap.elfDirty).toBe(true);
      expect(snap.verifyFeedback).toBeNull();
      await saveSpy.mock.results[0]!.value;
      await Promise.resolve();
      snap = session.getSnapshot();
      expect(snap.dirtyPaths.size).toBe(0);

      // Persisted payload must already contain the injected starter file and reset layout
      const persisted11 = saveSpy.mock.calls[0]![0];
      expect(persisted11.playerFiles.some((f) => f.path === 'include/bit_utils.h')).toBe(true);
      expect(persisted11.playerFiles.find((f) => f.path === 'src/extra.c')?.content).toBe(
        'int extra(void) { return 1; }\n',
      );
      expect(persisted11.layout.activeStageId).toBe('1-1');
      expect(persisted11.layout.editor.primaryPane.tabs).toEqual([
        { kind: 'file', path: 'include/bit_utils.h' },
      ]);

      // Pending debounce was cancelled
      await vi.advanceTimersByTimeAsync(200);
      expect(saveSpy).toHaveBeenCalledTimes(1);

      // Re-selecting the same stage 1-1 preserves open tabs
      expect(session.createFile('src/keep_tab.c').ok).toBe(true);
      saveSpy.mockClear();
      expect(session.selectStage('1-1').ok).toBe(true);
      snap = session.getSnapshot();
      expect(snap.layout?.editor.primaryPane.tabs).toContainEqual({
        kind: 'file',
        path: 'src/keep_tab.c',
      });

      // Transition to Stage 3-1 (Build Stage 4) injects Makefile into VFS and persists it
      saveSpy.mockClear();
      expect(session.selectStage('3-1').ok).toBe(true);
      snap = session.getSnapshot();
      expect(snap.activeStageId).toBe('3-1');
      expect(session.readFile('Makefile')).not.toBeNull();
      expect(saveSpy).toHaveBeenCalledTimes(1);
      expect(saveSpy.mock.calls[0]![0].playerFiles.some((f) => f.path === 'Makefile')).toBe(true);

      session.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it('records clearedAt & verifiedScenarioRev, captures cert milestone snapshot, and preserves regression metadata via simulation transport', async () => {
    const bridge = createInMemoryWorkspaceBridge({
      storage: new InMemoryStorage(),
      toolchain: new NativeCompilerToolchain(),
    });
    const simClient = new SimulationClient(new InProcessSimulationTransport());
    const bgSpy = vi.spyOn(simClient, 'verifyElfBackground');

    const initial = await bridge.loadWorkspace({ width: 1280, height: 720 });
    const seededDto: WorkspaceSnapshotDto = {
      ...initial,
      hasSavedWorkspace: true,
      layout: { ...initial.layout, activeStageId: '1-2' },
      stageProgress: {
        '0-1': { status: 'cleared', clearedAt: '2026-01-01T00:00:00.000Z', verifiedScenarioRev: 1 },
        '1-1': { status: 'cleared', clearedAt: '2026-01-02T00:00:00.000Z', verifiedScenarioRev: 1 },
        '1-2': { status: 'not_started' },
      },
      playerFiles: [
        {
          path: 'include/bit_utils.h',
          mtimeSeq: 1,
          content: `#pragma once
#include <stdint.h>
#include <stdbool.h>
static inline void reg_set_bit(volatile uint32_t *reg, uint8_t bit) { *reg |= (1u << bit); }
static inline void reg_clear_bit(volatile uint32_t *reg, uint8_t bit) { *reg &= ~(1u << bit); }
static inline bool reg_read_bit(const volatile uint32_t *reg, uint8_t bit) { return ((*reg >> bit) & 1u) != 0; }
static inline void reg_write_bit(volatile uint32_t *reg, uint8_t bit, bool val) {
  if (val) reg_set_bit(reg, bit); else reg_clear_bit(reg, bit);
}
`,
        },
        {
          path: 'src/main.c',
          mtimeSeq: 2,
          content: `#include <stdint.h>
#include <stdbool.h>
#define GPIO_DIR  (*(volatile uint32_t *)0x40001000u)
#define GPIO_BSRR (*(volatile uint32_t *)0x4000100Cu)
void gpio_init_outputs(void) { GPIO_DIR |= 0x7u; }
void gpio_set_status_led(bool on) { GPIO_BSRR = on ? (1u << 1) : (1u << (16 + 1)); }
void gpio_set_fault_led(bool on) { GPIO_BSRR = on ? (1u << 2) : (1u << (16 + 2)); }
void gpio_set_contactor_coil(bool on) { GPIO_BSRR = on ? (1u << 0) : (1u << (16 + 0)); }
int main(void) { gpio_init_outputs(); while (1) { gpio_set_status_led(true); } return 0; }
`,
        },
      ],
    };

    const session = new WorkspaceCampaignSession({
      persistence: createSeededPersistence(seededDto, bridge),
      build: bridge,
      simulation: simClient,
    });
    await session.loadWorkspace();

    // Build caches ELF and clears elfDirty; selectStage invalidates it
    const buildRes = await session.buildActiveStage();
    expect(buildRes.ok).toBe(true);
    expect(session.getSnapshot().elfDirty).toBe(false);
    expect(session.getSnapshot().cachedElf).not.toBeNull();

    // Verify 1-2 -> passes and runs 1-1 regression off-thread via verifyElfBackground
    const verifyRes = await session.verifyActiveStage();
    expect(verifyRes?.status).toBe('passed');
    expect(bgSpy).toHaveBeenCalledWith(expect.anything(), '1-1');

    let snap = session.getSnapshot();
    expect(snap.stageProgress['1-2']?.status).toBe('cleared');
    expect(snap.stageProgress['1-2']?.clearedAt).toBeDefined();
    expect(snap.stageProgress['1-2']?.verifiedScenarioRev).toBeGreaterThanOrEqual(1);
    expect(snap.stageProgress['1-1']).toEqual({
      status: 'cleared',
      clearedAt: '2026-01-02T00:00:00.000Z',
      verifiedScenarioRev: 1,
    });

    // Stage transition invalidates ELF cache
    expect(session.selectStage('ch1-cert').ok).toBe(true);
    snap = session.getSnapshot();
    expect(snap.elfDirty).toBe(true);
    expect(snap.cachedElf).toBeNull();

    // Mocked Cert verify captures milestone snapshot
    const certSimPort: WorkspaceSimulationPort = {
      verifyElf: async (_elf, stageId) => ({
        stageId,
        passed: true,
        scenarios: [{ id: 1, name: 'POST', status: 'passed' }],
        failedScenarioId: null,
        failureDiagnostic: null,
        haltReason: 'ebreak_pass',
        snapshot: {} as never,
      }),
      verifyElfBackground: async (_elf, stageId) => ({
        stageId,
        passed: true,
        scenarios: [],
        failedScenarioId: null,
        failureDiagnostic: null,
        haltReason: 'ebreak_pass',
        snapshot: {} as never,
      }),
    };
    const certBuildPort: WorkspaceBuildPort = {
      buildProject: bridge.buildProject,
      buildVerify: async (_files, _stageId) =>
        ({
          ok: true,
          elf: { entryPoint: 0, sections: [], symbols: [], lineTable: [] },
          diagnostics: [],
          rawLog: '',
        }) as never,
    };
    const certSession = new WorkspaceCampaignSession({
      persistence: createSeededPersistence(
        { ...seededDto, layout: { ...seededDto.layout, activeStageId: 'ch1-cert' } },
        bridge,
      ),
      build: certBuildPort,
      simulation: certSimPort,
    });
    await certSession.loadWorkspace();
    const certVerify = await certSession.verifyActiveStage();
    expect(certVerify?.status).toBe('passed');
    expect(certSession.getSnapshot().milestoneSnapshots['ch1-cert']).toBeDefined();
    expect(certSession.getSnapshot().milestoneSnapshots['ch1-cert']?.files.length).toBeGreaterThan(0);

    certSession.dispose();
    session.dispose();
    simClient.dispose();
  }, 30_000);

  it('discards stale regression results when stage changes, a new Verify starts, or save switches mid-flight', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const initial = await bridge.loadWorkspace({ width: 1280, height: 720 });
    const seededDto: WorkspaceSnapshotDto = {
      ...initial,
      hasSavedWorkspace: true,
      layout: { ...initial.layout, activeStageId: '1-2' },
      stageProgress: {
        '0-1': { status: 'cleared', clearedAt: '2026-01-01T00:00:00.000Z', verifiedScenarioRev: 1 },
        '1-1': { status: 'cleared', clearedAt: '2026-01-02T00:00:00.000Z', verifiedScenarioRev: 1 },
        '1-2': { status: 'not_started' },
      },
    };

    let resolveBg!: (res: Awaited<ReturnType<WorkspaceSimulationPort['verifyElfBackground']>>) => void;
    const bgPromise = new Promise<Awaited<ReturnType<WorkspaceSimulationPort['verifyElfBackground']>>>(
      (resolve) => {
        resolveBg = resolve;
      },
    );

    const simPort: WorkspaceSimulationPort = {
      verifyElf: async (_elf, stageId) => ({
        stageId,
        passed: true,
        scenarios: [{ id: 1, name: 'S1', status: 'passed' }],
        failedScenarioId: null,
        failureDiagnostic: null,
        haltReason: 'ebreak_pass',
        snapshot: {} as never,
      }),
      verifyElfBackground: () => bgPromise,
    };
    const buildPort: WorkspaceBuildPort = {
      buildProject: bridge.buildProject,
      buildVerify: async () =>
        ({
          ok: true,
          elf: { entryPoint: 0, sections: [], symbols: [], lineTable: [] },
          diagnostics: [],
          rawLog: '',
        }) as never,
    };

    const session = new WorkspaceCampaignSession({
      persistence: createSeededPersistence(seededDto, bridge),
      build: buildPort,
      simulation: simPort,
    });
    await session.loadWorkspace();

    const verifyPromise = session.verifyActiveStage();
    // Wait a tick for primary verify to complete and enter background regression
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    // Switch stage before background regression resolves
    expect(session.selectStage('1-3').ok).toBe(true);

    // Now resolve the stale background regression as failed
    resolveBg({
      stageId: '1-1',
      passed: false,
      scenarios: [{ id: 1, name: 'S1', status: 'failed' }],
      failedScenarioId: 1,
      failureDiagnostic: null,
      haltReason: 'ebreak_fail',
      snapshot: {} as never,
    });

    await verifyPromise;
    const snap = session.getSnapshot();
    expect(snap.activeStageId).toBe('1-3');
    expect(snap.verifyFeedback).toBeNull();
    // Stale regression failure must NOT overwrite 1-1's cleared status
    expect(snap.stageProgress['1-1']?.status).toBe('cleared');

    session.dispose();
  });

  it('triggers incremental rebuild on renamed file via monotonic mtimeSeq while keeping unchanged objects cached', async () => {
    const bridge = createInMemoryWorkspaceBridge({
      storage: new InMemoryStorage(),
      toolchain: new NativeCompilerToolchain(),
    });
    const initial = await bridge.loadWorkspace({ width: 1280, height: 720 });
    const buildMakefile = (compileSources: string[]) =>
      createDefaultMakefile({
        compileSources,
        linkObjects: compileSources.map((s) => `build/${s.replace(/\.c$/, '.o')}`),
        includeDirs: ['include'],
        defines: [],
        wall: false,
        optLevel: '-O0',
      });
    const seededDto: WorkspaceSnapshotDto = {
      ...initial,
      hasSavedWorkspace: true,
      layout: { ...initial.layout, activeStageId: '3-1' },
      playerFiles: [
        { path: 'src/main.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 1 },
        { path: 'src/helper.c', content: 'int helper_val(void) { return 7; }\n', mtimeSeq: 2 },
        { path: 'Makefile', content: buildMakefile(['src/main.c', 'src/helper.c']), mtimeSeq: 3 },
      ],
    };
    const session = new WorkspaceCampaignSession({
      persistence: createSeededPersistence(seededDto, bridge),
      build: bridge,
    });
    await session.loadWorkspace();

    const firstBuild = await session.buildActiveStage();
    expect(firstBuild.ok).toBe(true);
    if (firstBuild.ok) {
      expect(firstBuild.targetStatuses?.['build/src/helper.o']).toBe('Rebuilt');
      expect(firstBuild.targetStatuses?.['build/src/main.o']).toBe('Rebuilt');
    }

    // Second build with no changes uses cache
    const cachedBuild = await session.buildActiveStage();
    expect(cachedBuild.ok).toBe(true);
    if (cachedBuild.ok) {
      expect(cachedBuild.targetStatuses?.['build/src/helper.o']).toBe('Cached');
      expect(cachedBuild.targetStatuses?.['build/src/main.o']).toBe('Cached');
    }

    // Rename file -> mtimeSeq increments -> renamed object rebuilds while main.o stays cached
    const seqBeforeRename = session.readFile('src/helper.c')!.mtimeSeq;
    expect(session.renameFile('src/helper.c', 'src/helper_v2.c').ok).toBe(true);
    expect(session.readFile('src/helper_v2.c')!.mtimeSeq).toBeGreaterThan(seqBeforeRename);
    expect(
      session.updateFileContent('Makefile', buildMakefile(['src/main.c', 'src/helper_v2.c'])).ok,
    ).toBe(true);

    const afterRenameBuild = await session.buildActiveStage();
    expect(afterRenameBuild.ok).toBe(true);
    if (afterRenameBuild.ok) {
      expect(afterRenameBuild.targetStatuses?.['build/src/helper_v2.o']).toBe('Rebuilt');
      expect(afterRenameBuild.targetStatuses?.['build/src/main.o']).toBe('Cached');
    }

    session.dispose();
  });

  it('marks regressed stage needs_reverify while preserving passing stage verifiedScenarioRev, and discards stale regression on new Verify or save switch', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const initial = await bridge.loadWorkspace({ width: 1280, height: 720 });
    const seededDto: WorkspaceSnapshotDto = {
      ...initial,
      hasSavedWorkspace: true,
      layout: { ...initial.layout, activeStageId: '1-3' },
      stageProgress: {
        '0-1': { status: 'cleared', clearedAt: '2026-01-01T00:00:00.000Z', verifiedScenarioRev: 1 },
        '1-1': { status: 'cleared', clearedAt: '2026-01-02T00:00:00.000Z', verifiedScenarioRev: 1 },
        '1-2': { status: 'cleared', clearedAt: '2026-01-03T00:00:00.000Z', verifiedScenarioRev: 1 },
        '1-3': { status: 'not_started' },
      },
    };

    let verifyCall = 0;
    let resolveGate1!: () => void;
    const gate1 = new Promise<void>((resolve) => {
      resolveGate1 = resolve;
    });
    let gate1EnteredResolve!: () => void;
    const gate1Entered = new Promise<void>((resolve) => {
      gate1EnteredResolve = resolve;
    });
    let resolveGate3!: () => void;
    const gate3 = new Promise<void>((resolve) => {
      resolveGate3 = resolve;
    });
    let gate3EnteredResolve!: () => void;
    const gate3Entered = new Promise<void>((resolve) => {
      gate3EnteredResolve = resolve;
    });

    const makeBgResult = (stageId: string, passed: boolean) => ({
      stageId,
      passed,
      scenarios: [{ id: 1, name: 'S1', status: passed ? ('passed' as const) : ('failed' as const) }],
      failedScenarioId: passed ? null : 1,
      failureDiagnostic: null,
      haltReason: passed ? ('ebreak_pass' as const) : ('ebreak_fail' as const),
      snapshot: {} as never,
    });
    const simPort: WorkspaceSimulationPort = {
      verifyElf: async (_elf, stageId) => {
        verifyCall += 1;
        return {
          stageId,
          passed: true,
          scenarios: [{ id: 1, name: 'S1', status: 'passed' }],
          failedScenarioId: null,
          failureDiagnostic: null,
          haltReason: 'ebreak_pass',
          snapshot: {} as never,
        };
      },
      verifyElfBackground: async (_elf, stageId) => {
        const call = verifyCall;
        if (call === 1) {
          gate1EnteredResolve();
          await gate1;
          return makeBgResult(stageId, false);
        }
        if (call === 2) {
          return makeBgResult(stageId, stageId !== '1-2');
        }
        gate3EnteredResolve();
        await gate3;
        return makeBgResult(stageId, false);
      },
    };
    const buildPort: WorkspaceBuildPort = {
      buildProject: bridge.buildProject,
      buildVerify: async () =>
        ({
          ok: true,
          elf: { entryPoint: 0, sections: [], symbols: [], lineTable: [] },
          diagnostics: [],
          rawLog: '',
        }) as never,
    };

    const session = new WorkspaceCampaignSession({
      persistence: createSeededPersistence(seededDto, bridge),
      build: buildPort,
      simulation: simPort,
    });
    await session.loadWorkspace();

    // 1) Start first Verify; supersede it with a new Verify before background regression resolves
    const firstVerify = session.verifyActiveStage();
    await gate1Entered;

    const secondVerify = session.verifyActiveStage();
    const secondOutcome = await secondVerify;
    expect(secondOutcome?.status).toBe('passed');

    // Now release the stale first run's background regression (returns failed) -> must be discarded
    resolveGate1();
    expect(await firstVerify).toBeNull();

    let snap = session.getSnapshot();
    expect(snap.stageProgress['1-1']).toEqual({
      status: 'cleared',
      clearedAt: '2026-01-02T00:00:00.000Z',
      verifiedScenarioRev: 1,
    });
    expect(snap.stageProgress['1-2']?.status).toBe('needs_reverify');
    expect(snap.verifyFeedback?.regressedStageIds).toContain('1-2');

    // 2) Switch save mid-flight -> stale regression result is discarded
    const thirdVerify = session.verifyActiveStage();
    await gate3Entered;
    await session.createSave({ name: 'Isolated Save' });
    resolveGate3();
    expect(await thirdVerify).toBeNull();
    snap = session.getSnapshot();
    expect(snap.activeSaveName).toBe('Isolated Save');
    expect(snap.verifyFeedback).toBeNull();

    session.dispose();
  });

  it('supports layout, buildConfig, quickFix, feedback dismissal, forced flush, and imported snapshot commands', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const saveSpy = vi.fn(bridge.saveWorkspace);
    const session = new WorkspaceCampaignSession({
      persistence: { ...bridge, saveWorkspace: saveSpy },
    });
    await session.loadWorkspace();
    saveSpy.mockClear();

    // updateLayout (immediate)
    session.updateLayout((prev) => ({ ...prev, activeMode: 'tech_tree' }));
    expect(session.getSnapshot().layout?.activeMode).toBe('tech_tree');
    expect(saveSpy).toHaveBeenCalledTimes(1);

    // updateBuildConfig invalidates build & persists
    saveSpy.mockClear();
    const nextConfig = {
      ...session.getSnapshot().buildConfig,
      optLevel: '-O2' as const,
    };
    session.updateBuildConfig(nextConfig);
    expect(session.getSnapshot().buildConfig.optLevel).toBe('-O2');
    expect(session.getSnapshot().elfDirty).toBe(true);
    expect(saveSpy).toHaveBeenCalledTimes(1);

    // applyQuickFix writes through VFS, increments mtimeSeq, clears matching diag
    const beforeSeq =
      session.getSnapshot().playerFiles.find((f) => f.path === 'src/main.c')?.mtimeSeq ?? 0;
    const fix = {
      label: 'Fix line 1',
      file: 'src/main.c',
      line: 1,
      replacementLine: '// fixed by quickfix',
    };
    session.setDiagnostics([
      {
        stage: 'compile',
        stageLabel: 'Compile',
        severity: 'error',
        message: 'err',
        explanation: 'exp',
        file: 'src/main.c',
        line: 1,
        column: 1,
        manualSectionId: 'mcu-gpio',
        quickFix: fix,
      },
    ]);
    expect(session.applyQuickFix(fix).ok).toBe(true);
    const fixedFile = session.getSnapshot().playerFiles.find((f) => f.path === 'src/main.c');
    expect(fixedFile?.content.startsWith('// fixed by quickfix')).toBe(true);
    expect(fixedFile?.mtimeSeq).toBeGreaterThan(beforeSeq);
    expect(session.getSnapshot().diagnostics).toHaveLength(0);

    // forced flush persists even with no dirtyPaths or pending timer
    saveSpy.mockClear();
    await session.flushPendingSave({ force: true });
    expect(saveSpy).toHaveBeenCalledTimes(1);

    // applyImportedSnapshot resets transient state and applies imported DTO
    session.toggleBreakpoint('src/main.c', 1);
    expect(session.getSnapshot().breakpoints).toHaveLength(1);
    const importedDto = await bridge.loadWorkspace({ width: 1280, height: 800 });
    await session.applyImportedSnapshot({
      ...importedDto,
      layout: { ...importedDto.layout, activeMode: 'tech_tree' },
    });
    expect(session.getSnapshot().breakpoints).toHaveLength(0);
    expect(session.getSnapshot().layout?.activeMode).toBe('tech_tree');

    session.dispose();
  });

  it('passes Ch 1 cumulative regression for 1-1~1-3 when verifying 1-4+ firmware with #include <mcu.h>, while still catching real regressions', async () => {
    const registry = new CurriculumRegistry();
    const toolchain = new NativeCompilerToolchain();
    const bridge = createInMemoryWorkspaceBridge(toolchain);
    const initial = await bridge.loadWorkspace({ width: 1280, height: 720 });
    const bitUtilsHeader = buildGoldenFixtureForStage('1-1', registry).playerFiles.find(
      (file) => file.path === 'include/bit_utils.h',
    )!;
    const ch1GoldenMain = buildGoldenFixtureForStage('1-5', registry).playerFiles.find(
      (file) => file.path === 'src/main.c',
    )!;
    const simClient = new SimulationClient(new InProcessSimulationTransport());

    const seededDto: WorkspaceSnapshotDto = {
      ...initial,
      hasSavedWorkspace: true,
      layout: { ...initial.layout, activeStageId: '1-4' },
      playerFiles: [
        { ...bitUtilsHeader, mtimeSeq: 1 },
        { ...ch1GoldenMain, mtimeSeq: 2 },
      ],
      stageProgress: {
        '0-1': { status: 'cleared', clearedAt: '2026-01-01T00:00:00.000Z', verifiedScenarioRev: 1 },
        '1-1': { status: 'cleared', clearedAt: '2026-01-02T00:00:00.000Z', verifiedScenarioRev: 1 },
        '1-2': { status: 'cleared', clearedAt: '2026-01-03T00:00:00.000Z', verifiedScenarioRev: 1 },
        '1-3': { status: 'cleared', clearedAt: '2026-01-04T00:00:00.000Z', verifiedScenarioRev: 1 },
        '1-4': { status: 'not_started' },
      },
    };

    const session = new WorkspaceCampaignSession({
      persistence: createSeededPersistence(seededDto, bridge),
      build: {
        buildProject: bridge.buildProject,
        buildVerify: bridge.buildVerify,
      },
      simulation: simClient,
    });
    await session.loadWorkspace();

    // 1) Verify 1-4 with <#include <mcu.h>>: 1-1..1-3 must stay cleared with zero regression warnings
    const outcome14 = await session.verifyActiveStage();
    expect(outcome14?.status).toBe('passed');
    if (outcome14?.status === 'passed') {
      expect(outcome14.regressedStageIds).toEqual([]);
    }
    let snap = session.getSnapshot();
    expect(snap.stageProgress['1-1']?.status).toBe('cleared');
    expect(snap.stageProgress['1-2']?.status).toBe('cleared');
    expect(snap.stageProgress['1-3']?.status).toBe('cleared');
    expect(snap.verifyFeedback?.regressedStageIds).toEqual([]);

    // 2) Advance to 1-5 and ch1-cert: no false regression warnings
    session.selectStage('1-5');
    const outcome15 = await session.verifyActiveStage();
    expect(outcome15?.status).toBe('passed');
    if (outcome15?.status === 'passed') {
      expect(outcome15.regressedStageIds).toEqual([]);
    }
    session.selectStage('ch1-cert');
    const outcomeCert = await session.verifyActiveStage();
    expect(outcomeCert?.status).toBe('passed');
    if (outcomeCert?.status === 'passed') {
      expect(outcomeCert.regressedStageIds).toEqual([]);
    }
    snap = session.getSnapshot();
    expect(snap.stageProgress['1-1']?.status).toBe('cleared');
    expect(snap.stageProgress['1-2']?.status).toBe('cleared');
    expect(snap.stageProgress['1-3']?.status).toBe('cleared');
    expect(snap.stageProgress['ch1-cert']?.status).toBe('cleared');
    expect(snap.verifyFeedback?.regressedStageIds).toEqual([]);

    // 3) Inject real 1-2 & 1-3 functional regressions (clobber GPIO->OUT and break gpio_read_aux)
    const regressedMain = ch1GoldenMain.content
      .replace(
        'GPIO->BSRR = on ? (1u << 1) : (1u << (16 + 1));',
        'GPIO->OUT = on ? (1u << 1) : 0u;',
      )
      .replace(
        'return (GPIO->IN & (1u << 8)) != 0u;',
        'return false;',
      );
    session.selectStage('1-4');
    session.updateFileContent('src/main.c', regressedMain);
    const regressedOutcome = await session.verifyActiveStage();
    expect(regressedOutcome?.status).toBe('passed');
    if (regressedOutcome?.status === 'passed') {
      expect(regressedOutcome.regressedStageIds).toEqual(['1-2', '1-3']);
    }
    snap = session.getSnapshot();
    expect(snap.stageProgress['1-1']?.status).toBe('cleared');
    expect(snap.stageProgress['1-2']?.status).toBe('needs_reverify');
    expect(snap.stageProgress['1-3']?.status).toBe('needs_reverify');

    session.dispose();
  }, 30_000);

  it('clears dirtyPaths only after saveWorkspace resolves for the matching revision', async () => {
    vi.useFakeTimers();
    try {
      const bridge = createInMemoryWorkspaceBridge();
      type DeferredSave = {
        resolve: (value: WorkspaceSnapshotDto) => void;
        reject: (err: Error) => void;
        promise: Promise<WorkspaceSnapshotDto>;
      };
      const pendingSaves: DeferredSave[] = [];
      const createDeferred = (): DeferredSave => {
        let resolve!: (value: WorkspaceSnapshotDto) => void;
        let reject!: (err: Error) => void;
        const promise = new Promise<WorkspaceSnapshotDto>((res, rej) => {
          resolve = res;
          reject = rej;
        });
        return { resolve, reject, promise };
      };

      const persistence: WorkspacePersistencePort = {
        loadWorkspace: (viewport) => bridge.loadWorkspace(viewport),
        saveWorkspace: (payload) => {
          const deferred = createDeferred();
          pendingSaves.push(deferred);
          void bridge.saveWorkspace(payload);
          return deferred.promise;
        },
        createSave: (payload) => bridge.createSave(payload),
        loadSave: (saveId, viewport) => bridge.loadSave(saveId, viewport),
      };

      const session = new WorkspaceCampaignSession({
        persistence,
        saveDebounceMs: 150,
      });
      const initialDto = await session.loadWorkspace();
      const baseSaved: WorkspaceSnapshotDto = {
        hasSavedWorkspace: true,
        activeSaveId: initialDto.activeSaveId ?? undefined,
        activeSaveName: initialDto.activeSaveName,
        playerFiles: [...initialDto.playerFiles],
        layout: initialDto.layout!,
        stageProgress: {},
        milestoneSnapshots: {},
        buildConfig: initialDto.buildConfig,
      };

      // 1) Pending save keeps dirtyPaths populated until saveWorkspace resolves
      session.updateFileContent('src/main.c', 'int main(void) { return 1; }\n');
      expect(session.getSnapshot().dirtyPaths.has('src/main.c')).toBe(true);

      await vi.advanceTimersByTimeAsync(150);
      expect(pendingSaves).toHaveLength(1);
      expect(session.getSnapshot().dirtyPaths.has('src/main.c')).toBe(true);

      // 2) Resolving save clears dirtyPaths
      pendingSaves[0]!.resolve(baseSaved);
      await Promise.resolve();
      await Promise.resolve();
      expect(session.getSnapshot().dirtyPaths.size).toBe(0);

      // 3) Editing while save is in flight keeps path dirty until subsequent save resolves
      session.updateFileContent('src/main.c', 'int main(void) { return 2; }\n');
      expect(session.getSnapshot().dirtyPaths.has('src/main.c')).toBe(true);

      await vi.advanceTimersByTimeAsync(150);
      expect(pendingSaves).toHaveLength(2);
      expect(session.getSnapshot().dirtyPaths.has('src/main.c')).toBe(true);

      // Edit again while second save is still pending
      session.updateFileContent('src/main.c', 'int main(void) { return 3; }\n');
      pendingSaves[1]!.resolve(baseSaved);
      await Promise.resolve();
      await Promise.resolve();
      expect(session.getSnapshot().dirtyPaths.has('src/main.c')).toBe(true);

      await vi.advanceTimersByTimeAsync(150);
      expect(pendingSaves).toHaveLength(3);
      pendingSaves[2]!.resolve(baseSaved);
      await Promise.resolve();
      await Promise.resolve();
      expect(session.getSnapshot().dirtyPaths.size).toBe(0);

      // 4) Rejected save keeps dirtyPaths populated
      session.updateFileContent('src/main.c', 'int main(void) { return 4; }\n');
      await vi.advanceTimersByTimeAsync(150);
      expect(pendingSaves).toHaveLength(4);
      pendingSaves[3]!.reject(new Error('disk full'));
      await Promise.resolve();
      await Promise.resolve();
      expect(session.getSnapshot().dirtyPaths.has('src/main.c')).toBe(true);

      session.dispose();
    } finally {
      vi.useRealTimers();
    }
  });
});
