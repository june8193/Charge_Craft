import { describe, expect, it, vi } from 'vitest';
import { getSharedCurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import { openEditorTab, splitEditorPane } from '../../src/core/persistence/DockedWorkbenchLayout';
import {
  WorkspaceCampaignSession,
  type WorkspaceAuxiliaryPort,
} from '../../src/core/session/WorkspaceCampaignSession';
import {
  resolveDocTabViewState,
  resolveEditorFileViewState,
} from '../../src/core/session/editorViewResolution';
import {
  formatAuxiliaryResourceKey,
  type AuxiliaryClosedEvent,
  type AuxiliaryCommand,
  type AuxiliarySyncState,
  type AuxiliaryWindowTarget,
} from '../../src/core/session/workspaceContracts';
import { createInitialSimulationSnapshot } from '../../src/core/simulation/SimulationSession';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';

describe('editorViewResolution', () => {
  it('returns the shared CurriculumRegistry singleton', () => {
    const a = getSharedCurriculumRegistry();
    const b = getSharedCurriculumRegistry();
    expect(a).toBe(b);
  });

  it('resolves player files, dirty flags, breakpoints, and execution line identically for main and auxiliary views', () => {
    const pausedSnapshot = {
      ...createInitialSimulationSnapshot(),
      status: 'paused' as const,
      location: { file: './src/main.c', line: 12, column: 3 },
    };

    const resolved = resolveEditorFileViewState({
      filePath: 'src/main.c',
      stageId: '1-4',
      playerFiles: [
        { path: 'src/main.c', content: 'int main(void) { return 0; }\n' },
        { path: 'include/hal.h', content: 'void hal_init(void);\n' },
      ],
      dirtyPaths: ['src/main.c'],
      breakpoints: [
        { file: 'src/main.c', line: 4 },
        { file: 'src/other.c', line: 9 },
        { file: 'src/main.c', line: 12 },
      ],
      displayedSnapshot: pausedSnapshot,
    });

    expect(resolved).toEqual({
      content: 'int main(void) { return 0; }\n',
      isPublicSystemHeader: false,
      isDirty: true,
      breakpoints: [4, 12],
      executionLine: 12,
    });

    // Running or idle snapshot never reports an execution line
    const runningResolved = resolveEditorFileViewState({
      filePath: 'src/main.c',
      stageId: '1-4',
      playerFiles: [{ path: 'src/main.c', content: 'int main(void) {}\n' }],
      dirtyPaths: new Set<string>(),
      breakpoints: [],
      displayedSnapshot: { ...pausedSnapshot, status: 'running' },
    });
    expect(runningResolved.executionLine).toBeNull();
    expect(runningResolved.isDirty).toBe(false);

    // Fault snapshot DOES report execution line
    const faultResolved = resolveEditorFileViewState({
      filePath: 'src/main.c',
      stageId: '1-4',
      playerFiles: [{ path: 'src/main.c', content: 'int main(void) {}\n' }],
      dirtyPaths: new Set<string>(),
      breakpoints: [],
      displayedSnapshot: { ...pausedSnapshot, status: 'fault' },
    });
    expect(faultResolved.executionLine).toBe(12);
  });

  it('resolves public system headers as read-only and never dirty, and hides internal system files', () => {
    const idleSnapshot = createInitialSimulationSnapshot();
    const header = resolveEditorFileViewState({
      filePath: 'system/include/mcu.h',
      stageId: '1-4',
      playerFiles: [],
      dirtyPaths: new Set(['system/include/mcu.h']),
      breakpoints: [{ file: 'system/include/mcu.h', line: 2 }],
      displayedSnapshot: idleSnapshot,
    });
    expect(header.isPublicSystemHeader).toBe(true);
    expect(header.isDirty).toBe(false);
    expect(header.content).toContain('#define');
    expect(header.breakpoints).toEqual([2]);
    expect(header.executionLine).toBeNull();

    const hidden = resolveEditorFileViewState({
      filePath: 'system/verify_harness.c',
      stageId: '1-4',
      playerFiles: [],
      dirtyPaths: [],
      breakpoints: [],
      displayedSnapshot: idleSnapshot,
    });
    expect(hidden).toEqual({
      content: null,
      isPublicSystemHeader: false,
      isDirty: false,
      breakpoints: [],
      executionLine: null,
    });
  });

  it('resolves manual section and concept doc tabs with related sections and fallback titles', () => {
    const registry = getSharedCurriculumRegistry();

    const manual = resolveDocTabViewState(
      registry,
      { tab: 'datasheet', sectionId: 'mcu-gpio' },
      '0-1',
    );
    expect(manual.kind).toBe('manual');
    if (manual.kind === 'manual') {
      expect(manual.section).toBeDefined();
      expect(manual.title).toBe(manual.section!.title);
    }

    const missingManual = resolveDocTabViewState(
      registry,
      { tab: 'datasheet', sectionId: 'non-existent-doc' },
      '0-1',
    );
    expect(missingManual).toEqual({
      kind: 'manual',
      title: 'non-existent-doc',
      section: undefined,
      relatedSection: undefined,
    });

    const missingConcept = resolveDocTabViewState(
      registry,
      { tab: 'concepts', sectionId: 'non-existent-concept' },
      '0-1',
    );
    expect(missingConcept).toEqual({
      kind: 'concepts',
      title: 'non-existent-concept',
      concept: undefined,
      relatedSection: undefined,
    });

    const firstConcept = registry.getConceptEntries('0-1')[0];
    expect(firstConcept).toBeDefined();
    const concept = resolveDocTabViewState(
      registry,
      { tab: 'concepts', sectionId: firstConcept!.id },
      '0-1',
    );
    expect(concept.kind).toBe('concepts');
    if (concept.kind === 'concepts') {
      expect(concept.title).toBe(firstConcept!.title);
      expect(concept.concept?.id).toBe(firstConcept!.id);
    }
  });
});

function createFakeAuxiliaryPort() {
  let nextId = 1;
  const openByResource = new Map<string, { windowId: string; target: AuxiliaryWindowTarget }>();
  const syncListeners = new Set<(windowId: string) => void>();
  const closedListeners = new Set<(ev: AuxiliaryClosedEvent) => void>();
  const commandListeners = new Set<(cmd: AuxiliaryCommand) => void>();
  const syncedStates: AuxiliarySyncState[] = [];
  const openCalls: AuxiliaryWindowTarget[] = [];
  let closeAllCalls = 0;

  const port: WorkspaceAuxiliaryPort = {
    openAuxiliaryWindow: vi.fn(async (target: AuxiliaryWindowTarget) => {
      openCalls.push(target);
      const resourceKey = formatAuxiliaryResourceKey(target);
      const existing = openByResource.get(resourceKey);
      if (existing) {
        return { windowId: existing.windowId, resourceKey, reused: true };
      }
      const windowId = `aux-${nextId++}`;
      openByResource.set(resourceKey, { windowId, target });
      return { windowId, resourceKey, reused: false };
    }),
    closeAllAuxiliaryWindows: vi.fn(async () => {
      closeAllCalls += 1;
      const entries = [...openByResource.entries()];
      openByResource.clear();
      for (const [resourceKey, entry] of entries) {
        for (const listener of [...closedListeners]) {
          listener({ windowId: entry.windowId, resourceKey, target: entry.target });
        }
      }
      return entries.length;
    }),
    syncAuxiliaryState: vi.fn((state: AuxiliarySyncState) => {
      syncedStates.push(state);
    }),
    onAuxiliarySyncRequested: (listener) => {
      syncListeners.add(listener);
      return () => syncListeners.delete(listener);
    },
    onAuxiliaryClosed: (listener) => {
      closedListeners.add(listener);
      return () => closedListeners.delete(listener);
    },
    onAuxiliaryCommand: (listener) => {
      commandListeners.add(listener);
      return () => commandListeners.delete(listener);
    },
  };

  return {
    port,
    openByResource,
    syncedStates,
    openCalls,
    getCloseAllCalls: () => closeAllCalls,
    getListenerCounts: () => ({
      sync: syncListeners.size,
      closed: closedListeners.size,
      command: commandListeners.size,
    }),
    emitSyncRequest: (windowId: string) => {
      for (const listener of [...syncListeners]) listener(windowId);
    },
    emitClosed: (resourceKey: string) => {
      const entry = openByResource.get(resourceKey);
      if (!entry) return;
      openByResource.delete(resourceKey);
      for (const listener of [...closedListeners]) {
        listener({ windowId: entry.windowId, resourceKey, target: entry.target });
      }
    },
    emitExternalClosed: (ev: AuxiliaryClosedEvent) => {
      for (const listener of [...closedListeners]) listener(ev);
    },
    emitCommand: (cmd: AuxiliaryCommand) => {
      for (const listener of [...commandListeners]) listener(cmd);
    },
  };
}

describe('Headless auxiliary window state machine (WorkspaceCampaignSession)', () => {
  it('pops out editor tab & scope, guards against duplicate pop-outs, and docks back to original pane on close', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const aux = createFakeAuxiliaryPort();
    const session = new WorkspaceCampaignSession({
      persistence: bridge,
      auxiliary: aux.port,
      getViewport: () => ({ width: 1440, height: 900 }),
    });

    await session.loadWorkspace();
    session.createFile('include/hal_led.h');
    // Split and keep hal_led.h in secondary pane so we verify original pane restoration
    session.updateLayout((prev) => {
      const split = splitEditorPane(prev, { width: 1440, height: 900 });
      return openEditorTab(
        split,
        { kind: 'file', path: 'include/hal_led.h' },
        { width: 1440, height: 900 },
        'secondary',
      );
    });

    const secIndex = session
      .getSnapshot()
      .layout!.editor.secondaryPane!.tabs.findIndex(
        (t) => t.kind === 'file' && t.path === 'include/hal_led.h',
      );
    expect(secIndex).toBeGreaterThanOrEqual(0);

    // 1. Pop out editor tab from secondary pane
    session.popOutTab('secondary', secIndex);
    await vi.waitFor(() => {
      expect(session.getSnapshot().openAuxiliaryCount).toBe(1);
    });
    expect(session.isFilePoppedOut('include/hal_led.h')).toBe(true);
    expect(
      session
        .getSnapshot()
        .layout!.editor.secondaryPane?.tabs.some(
          (t) => t.kind === 'file' && t.path === 'include/hal_led.h',
        ) ?? false,
    ).toBe(false);
    expect(aux.openCalls).toEqual([{ kind: 'file', path: 'include/hal_led.h' }]);
    expect(aux.syncedStates.length).toBeGreaterThan(0);

    // 2. Duplicate pop-out of same file focuses existing window without inflating openAuxiliaryCount
    //    or losing the original secondary pane metadata
    session.updateLayout((prev) =>
      openEditorTab(
        prev,
        { kind: 'file', path: 'include/hal_led.h' },
        { width: 1440, height: 900 },
        'primary',
      ),
    );
    const primDupIdx = session
      .getSnapshot()
      .layout!.editor.primaryPane.tabs.findIndex(
        (t) => t.kind === 'file' && t.path === 'include/hal_led.h',
      );
    session.popOutTab('primary', primDupIdx);
    await vi.waitFor(() => {
      expect(aux.openCalls).toHaveLength(2);
    });
    expect(session.getSnapshot().openAuxiliaryCount).toBe(1);

    // 3. Pop out oscilloscope twice -> reused, openAuxiliaryCount is 2 (file + scope)
    session.popOutScope();
    await vi.waitFor(() => {
      expect(session.getSnapshot().openAuxiliaryCount).toBe(2);
    });
    expect(session.getSnapshot().isScopePoppedOut).toBe(true);
    session.popOutScope();
    await vi.waitFor(() => {
      expect(aux.openCalls).toHaveLength(4);
    });
    expect(session.getSnapshot().openAuxiliaryCount).toBe(2);

    // 4. Close scope auxiliary window -> clears isScopePoppedOut and decrements count
    aux.emitClosed('scope');
    expect(session.getSnapshot().isScopePoppedOut).toBe(false);
    expect(session.getSnapshot().openAuxiliaryCount).toBe(1);

    // 5. Close file auxiliary window -> automatically docks back into ORIGINAL secondary pane
    aux.emitClosed('file:include/hal_led.h');
    expect(session.isFilePoppedOut('include/hal_led.h')).toBe(false);
    expect(session.getSnapshot().openAuxiliaryCount).toBe(0);
    expect(
      session
        .getSnapshot()
        .layout!.editor.secondaryPane?.tabs.some(
          (t) => t.kind === 'file' && t.path === 'include/hal_led.h',
        ),
    ).toBe(true);

    // 6. Untracked auxiliary close falls back to ev.target on primary pane
    aux.emitExternalClosed({
      windowId: 'aux-untracked',
      resourceKey: 'doc:datasheet:mcu-gpio',
      target: { kind: 'doc', tab: 'datasheet', sectionId: 'mcu-gpio' },
    });
    expect(session.getSnapshot().openAuxiliaryCount).toBe(0);
    expect(
      session
        .getSnapshot()
        .layout!.editor.primaryPane.tabs.some(
          (t) => t.kind === 'doc' && t.sectionId === 'mcu-gpio',
        ),
    ).toBe(true);

    session.dispose();
    expect(aux.getListenerCounts()).toEqual({ sync: 0, closed: 0, command: 0 });
  });

  it('derives live sync state, routes auxiliary commands, and jumps popped-out files via tryFocusPoppedOutFile', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const aux = createFakeAuxiliaryPort();
    const onOpenManualSection = vi.fn();
    const onAuxiliaryNavigate = vi.fn();
    const querySnapshotAtCycle = vi.fn();

    const session = new WorkspaceCampaignSession({
      persistence: bridge,
      auxiliary: aux.port,
      simulation: {
        verifyElf: async () => {
          throw new Error('unused');
        },
        verifyElfBackground: async () => {
          throw new Error('unused');
        },
        querySnapshotAtCycle,
        setBreakpoints: vi.fn(),
        setSpeed: vi.fn(),
        reset: vi.fn(),
      },
      onOpenManualSection,
      onAuxiliaryNavigate,
    });

    await session.loadWorkspace();
    session.createFile('src/driver.c');
    session.popOutTab('primary', 1);
    await vi.waitFor(() => {
      expect(session.getSnapshot().openAuxiliaryCount).toBe(1);
    });

    // Sync request pushes current derived state immediately
    aux.syncedStates.length = 0;
    aux.emitSyncRequest('aux-external');
    expect(aux.syncedStates).toHaveLength(1);
    expect(aux.syncedStates[0]!.activeStageId).toBe('0-1');

    // Code edit command updates VFS, dirtyPaths, and auto-broadcasts sync
    aux.emitCommand({
      type: 'code-change',
      filePath: 'src/driver.c',
      content: 'int drv(void) { return 42; }\n',
    });
    expect(session.readFile('src/driver.c')?.content).toBe('int drv(void) { return 42; }\n');
    expect(session.getSnapshot().dirtyPaths.has('src/driver.c')).toBe(true);
    expect(aux.syncedStates.at(-1)?.dirtyPaths).toContain('src/driver.c');

    // Breakpoint toggle command updates breakpoints and auto-broadcasts sync
    aux.emitCommand({ type: 'toggle-breakpoint', filePath: 'src/driver.c', line: 1 });
    expect(session.getSnapshot().breakpoints).toEqual([{ file: 'src/driver.c', line: 1 }]);
    expect(aux.syncedStates.at(-1)?.breakpoints).toEqual([{ file: 'src/driver.c', line: 1 }]);

    // Snapshot cycle command routes to simulation port
    aux.emitCommand({ type: 'select-snapshot-cycle', cycle: 55 });
    expect(querySnapshotAtCycle).toHaveBeenCalledWith(55);

    // Manual & navigation commands delegate to injected handlers
    aux.emitCommand({ type: 'open-manual-section', manualSectionId: 'mcu-gpio' });
    expect(onOpenManualSection).toHaveBeenCalledWith('mcu-gpio');

    aux.emitCommand({
      type: 'navigate-to-location',
      target: { file: 'src/main.c', line: 3, column: 2 },
      origin: { file: 'src/driver.c', line: 1, column: 5 },
    });
    expect(onAuxiliaryNavigate).toHaveBeenCalledWith(
      { file: 'src/main.c', line: 3, column: 2 },
      { file: 'src/driver.c', line: 1, column: 5 },
    );

    // Navigating to a popped-out file focuses window + bumps auxJumpToLocation
    expect(session.tryFocusPoppedOutFile({ file: 'src/main.c', line: 1, column: 1 })).toBe(false);
    expect(session.tryFocusPoppedOutFile({ file: 'src/driver.c', line: 7, column: 4 })).toBe(true);
    expect(session.getSnapshot().auxJumpToLocation).toEqual({
      filePath: 'src/driver.c',
      line: 7,
      column: 4,
      seq: 1,
    });
    expect(aux.syncedStates.at(-1)?.auxJumpToLocation).toEqual({
      filePath: 'src/driver.c',
      line: 7,
      column: 4,
      seq: 1,
    });
    expect(aux.openCalls.at(-1)).toEqual({ kind: 'file', path: 'src/driver.c' });

    // Derived sync payload getter matches broadcast state
    const directSync = session.getAuxiliarySyncState();
    expect(directSync.dirtyPaths).toContain('src/driver.c');
    expect(directSync.breakpoints).toEqual([{ file: 'src/driver.c', line: 1 }]);
    expect(directSync.includeDirs).toEqual(session.getSnapshot().buildConfig.includeDirs);
    expect(directSync.auxJumpToLocation?.seq).toBe(1);

    session.dispose();
  });

  it('restores popped-out tabs on closeAllAuxiliaryWindows({ restoreTabs: true }) and discards them on save switch', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const aux = createFakeAuxiliaryPort();
    const session = new WorkspaceCampaignSession({
      persistence: bridge,
      auxiliary: aux.port,
      getViewport: () => ({ width: 1440, height: 900 }),
    });

    await session.loadWorkspace();
    const secondSave = await bridge.createSave({ name: 'Other Save' });

    session.createFile('include/a.h');
    session.createFile('include/b.h');
    session.popOutTab('primary', 1);
    session.popOutTab('primary', 1);
    session.popOutScope();
    await vi.waitFor(() => {
      expect(session.getSnapshot().openAuxiliaryCount).toBe(3);
    });

    // Return-to-home flow: close all with restoreTabs: true restores both tabs once without
    // mid-teardown sync broadcasts or redundant per-window saves
    await session.flushPendingSave();
    const saveSpy = vi.spyOn(bridge, 'saveWorkspace');
    aux.syncedStates.length = 0;
    const origCloseAll = aux.port.closeAllAuxiliaryWindows;
    aux.port.closeAllAuxiliaryWindows = vi.fn(async () => {
      // Late sync request during teardown must be ignored
      aux.emitSyncRequest('aux-late-during-close');
      return origCloseAll();
    });
    await session.closeAllAuxiliaryWindows({ restoreTabs: true });
    aux.port.closeAllAuxiliaryWindows = origCloseAll;

    expect(aux.getCloseAllCalls()).toBe(1);
    expect(aux.syncedStates).toEqual([]);
    expect(saveSpy).toHaveBeenCalledTimes(1);
    saveSpy.mockRestore();
    expect(session.getSnapshot().openAuxiliaryCount).toBe(0);
    expect(session.getSnapshot().isScopePoppedOut).toBe(false);
    expect(session.getSnapshot().auxJumpToLocation).toBeNull();
    const restoredTabs = session.getSnapshot().layout!.editor.primaryPane.tabs;
    expect(restoredTabs.filter((t) => t.kind === 'file' && t.path === 'include/a.h')).toHaveLength(1);
    expect(restoredTabs.filter((t) => t.kind === 'file' && t.path === 'include/b.h')).toHaveLength(1);

    // Pop out again, then switch save -> closes old aux windows and does NOT leak old tabs into new save
    const idxA = restoredTabs.findIndex((t) => t.kind === 'file' && t.path === 'include/a.h');
    session.popOutTab('primary', idxA);
    session.popOutScope();
    await vi.waitFor(() => {
      expect(session.getSnapshot().openAuxiliaryCount).toBe(2);
    });

    await session.loadSave(secondSave.activeSaveId!);
    expect(aux.getCloseAllCalls()).toBe(2);
    expect(session.getSnapshot().openAuxiliaryCount).toBe(0);
    expect(session.getSnapshot().isScopePoppedOut).toBe(false);
    expect(session.isFilePoppedOut('include/a.h')).toBe(false);
    expect(
      session
        .getSnapshot()
        .layout!.editor.primaryPane.tabs.some(
          (t) => t.kind === 'file' && t.path === 'include/a.h',
        ),
    ).toBe(false);

    // resetWorkspace also closes auxiliary windows and discards old popped-out state
    session.popOutScope();
    await vi.waitFor(() => {
      expect(session.getSnapshot().openAuxiliaryCount).toBe(1);
    });
    await session.resetWorkspace();
    expect(aux.getCloseAllCalls()).toBe(3);
    expect(session.getSnapshot().openAuxiliaryCount).toBe(0);
    expect(session.getSnapshot().isScopePoppedOut).toBe(false);

    // applyImportedSnapshot also closes auxiliary windows cleanly
    const importedDto = await bridge.loadSave(secondSave.activeSaveId!);
    session.popOutScope();
    await vi.waitFor(() => {
      expect(session.getSnapshot().openAuxiliaryCount).toBe(1);
    });
    await session.applyImportedSnapshot(importedDto);
    expect(aux.getCloseAllCalls()).toBe(4);
    expect(session.getSnapshot().openAuxiliaryCount).toBe(0);
    expect(session.getSnapshot().isScopePoppedOut).toBe(false);

    session.dispose();
  });

  it('ignores stale async openAuxiliaryWindow resolution after closeAllAuxiliaryWindows', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    let resolveOpen!: (res: { windowId: string; resourceKey: string; reused: boolean }) => void;
    const auxPort: WorkspaceAuxiliaryPort = {
      openAuxiliaryWindow: () =>
        new Promise((resolve) => {
          resolveOpen = resolve;
        }),
      closeAllAuxiliaryWindows: async () => 0,
      syncAuxiliaryState: vi.fn(),
    };

    const session = new WorkspaceCampaignSession({
      persistence: bridge,
      auxiliary: auxPort,
    });

    await session.loadWorkspace();
    session.popOutScope();
    expect(session.getSnapshot().isScopePoppedOut).toBe(true);

    await session.closeAllAuxiliaryWindows({ restoreTabs: false });
    expect(session.getSnapshot().isScopePoppedOut).toBe(false);
    expect(session.getSnapshot().openAuxiliaryCount).toBe(0);

    // Late resolution must not resurrect openAuxiliaryCount
    resolveOpen({ windowId: 'aux-stale', resourceKey: 'scope', reused: false });
    await Promise.resolve();
    expect(session.getSnapshot().openAuxiliaryCount).toBe(0);

    session.dispose();
  });
});
