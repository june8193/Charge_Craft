import { describe, expect, it, vi } from 'vitest';
import {
  AuxiliaryWindowManager,
  type AuxiliaryBrowserWindowLike,
} from '../../src/main/AuxiliaryWindowManager';
import type { AuxiliarySyncState, AuxiliaryWindowTarget } from '../../src/main/ipcContract';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import { createInitialSimulationSnapshot } from '../../src/core/simulation/SimulationSession';

const INITIAL_SIM_SNAPSHOT = createInitialSimulationSnapshot();

function createFakeWindow() {
  const listeners = new Map<string, Array<(...args: unknown[]) => void>>();
  let destroyed = false;
  const sentMessages: Array<{ channel: string; payload: unknown }> = [];

  const win: AuxiliaryBrowserWindowLike = {
    isDestroyed: () => destroyed,
    show: vi.fn(),
    focus: vi.fn(),
    close: vi.fn(() => {
      if (destroyed) {
        return;
      }
      destroyed = true;
      for (const cb of listeners.get('closed') ?? []) {
        cb();
      }
    }),
    on: vi.fn((event: string, listener: (...args: unknown[]) => void) => {
      const list = listeners.get(event) ?? [];
      list.push(listener);
      listeners.set(event, list);
      return win;
    }),
    webContents: {
      send: vi.fn((channel: string, payload: unknown) => {
        sentMessages.push({ channel, payload });
      }),
    },
  };

  return {
    win,
    sentMessages,
    triggerClosed: () => {
      destroyed = true;
      for (const cb of listeners.get('closed') ?? []) {
        cb();
      }
    },
  };
}

describe('AuxiliaryWindowManager', () => {
  it('opens auxiliary windows for file, doc, and scope targets and prevents duplicate pop-outs by focusing existing window', () => {
    const created: Array<{ target: AuxiliaryWindowTarget; windowId: string; fake: ReturnType<typeof createFakeWindow> }> = [];
    const manager = new AuxiliaryWindowManager({
      createWindow: (target, windowId) => {
        const fake = createFakeWindow();
        created.push({ target, windowId, fake });
        return fake.win;
      },
    });

    const first = manager.openAuxiliaryWindow({ kind: 'file', path: 'src/main.c' });
    expect(first.reused).toBe(false);
    expect(first.resourceKey).toBe('file:src/main.c');
    expect(manager.getOpenWindows()).toHaveLength(1);

    // Duplicate pop-out of same file focuses existing window instead of creating another
    const dup = manager.openAuxiliaryWindow({ kind: 'file', path: 'src/main.c' });
    expect(dup.reused).toBe(true);
    expect(dup.windowId).toBe(first.windowId);
    expect(created).toHaveLength(1);
    expect(created[0].fake.win.show).toHaveBeenCalledTimes(1);
    expect(created[0].fake.win.focus).toHaveBeenCalledTimes(1);

    // Doc and Scope targets open distinct windows
    const docWin = manager.openAuxiliaryWindow({
      kind: 'doc',
      tab: 'datasheet',
      sectionId: 'gpio-overview',
    });
    const scopeWin = manager.openAuxiliaryWindow({ kind: 'scope' });
    expect(docWin.reused).toBe(false);
    expect(docWin.resourceKey).toBe('doc:datasheet:gpio-overview');
    expect(scopeWin.reused).toBe(false);
    expect(scopeWin.resourceKey).toBe('scope');
    expect(manager.getOpenWindows()).toHaveLength(3);
  });

  it('notifies onAuxiliaryClosed when an auxiliary window closes so the main window can restore it to dock', () => {
    const fakes = new Map<string, ReturnType<typeof createFakeWindow>>();
    const onClosed = vi.fn();
    const manager = new AuxiliaryWindowManager({
      createWindow: (_target, windowId) => {
        const fake = createFakeWindow();
        fakes.set(windowId, fake);
        return fake.win;
      },
      onAuxiliaryClosed: onClosed,
    });

    const opened = manager.openAuxiliaryWindow({ kind: 'scope' });
    expect(manager.getOpenWindows()).toHaveLength(1);

    fakes.get(opened.windowId)!.triggerClosed();
    expect(manager.getOpenWindows()).toHaveLength(0);
    expect(onClosed).toHaveBeenCalledTimes(1);
    expect(onClosed).toHaveBeenCalledWith({
      windowId: opened.windowId,
      resourceKey: 'scope',
      target: { kind: 'scope' },
    });

    // Can re-open after closing
    const reopened = manager.openAuxiliaryWindow({ kind: 'scope' });
    expect(reopened.reused).toBe(false);
    expect(manager.getOpenWindows()).toHaveLength(1);
  });

  it('closes all open auxiliary windows when main window closes and broadcasts state to open auxiliaries', () => {
    const fakes: Array<ReturnType<typeof createFakeWindow>> = [];
    const mainFake = createFakeWindow();
    const manager = new AuxiliaryWindowManager({
      createWindow: () => {
        const fake = createFakeWindow();
        fakes.push(fake);
        return fake.win;
      },
    });
    manager.attachMainWindow(mainFake.win);

    manager.openAuxiliaryWindow({ kind: 'file', path: 'src/main.c' });
    manager.openAuxiliaryWindow({ kind: 'scope' });
    expect(manager.getOpenWindows()).toHaveLength(2);

    manager.broadcastToAuxiliaries('charge-craft:aux:state-sync', { cycle: 42 });
    expect(fakes[0].sentMessages).toEqual([
      { channel: 'charge-craft:aux:state-sync', payload: { cycle: 42 } },
    ]);
    expect(fakes[1].sentMessages).toEqual([
      { channel: 'charge-craft:aux:state-sync', payload: { cycle: 42 } },
    ]);

    // Closing main window closes all auxiliaries without emitting dock-return events
    mainFake.triggerClosed();
    expect(fakes[0].win.close).toHaveBeenCalledTimes(1);
    expect(fakes[1].win.close).toHaveBeenCalledTimes(1);
    expect(manager.getOpenWindows()).toHaveLength(0);
  });

  it('closeAll({ notifyClosed: true }) closes all open auxiliary windows and emits onAuxiliaryClosed for each', () => {
    const fakes: Array<ReturnType<typeof createFakeWindow>> = [];
    const onClosed = vi.fn();
    const manager = new AuxiliaryWindowManager({
      createWindow: () => {
        const fake = createFakeWindow();
        fakes.push(fake);
        return fake.win;
      },
      onAuxiliaryClosed: onClosed,
    });

    manager.openAuxiliaryWindow({ kind: 'file', path: 'src/main.c' });
    manager.openAuxiliaryWindow({ kind: 'scope' });
    expect(manager.getOpenWindows()).toHaveLength(2);

    const closedCount = manager.closeAll({ notifyClosed: true });
    expect(closedCount).toBe(2);
    expect(manager.getOpenWindows()).toHaveLength(0);
    expect(onClosed).toHaveBeenCalledTimes(2);
  });

  it('synchronizes state, commands, sync requests, and close events through createInMemoryWorkspaceBridge', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const closedEvents: unknown[] = [];
    const syncRequests: string[] = [];
    const receivedStates: AuxiliarySyncState[] = [];
    const receivedCommands: unknown[] = [];

    const unsubClosed = bridge.onAuxiliaryClosed?.((ev) => closedEvents.push(ev));
    const unsubReq = bridge.onAuxiliarySyncRequested?.((id) => syncRequests.push(id));
    const unsubState = bridge.onAuxiliaryStateSync?.((st) => receivedStates.push(st));
    const unsubCmd = bridge.onAuxiliaryCommand?.((cmd) => receivedCommands.push(cmd));

    const open1 = await bridge.openAuxiliaryWindow!({ kind: 'file', path: 'src/main.c' });
    expect(open1.reused).toBe(false);
    const openDup = await bridge.openAuxiliaryWindow!({ kind: 'file', path: 'src/main.c' });
    expect(openDup.reused).toBe(true);
    expect(openDup.windowId).toBe(open1.windowId);

    bridge.requestAuxiliarySync!(open1.windowId);
    expect(syncRequests).toEqual([open1.windowId]);

    const sampleState: AuxiliarySyncState = {
      activeStageId: '1-2',
      playerFiles: [{ path: 'src/main.c', content: 'int x = 1;', mtimeSeq: 1 }],
      dirtyPaths: ['src/main.c'],
      breakpoints: [{ file: 'src/main.c', line: 1 }],
      simStatus: 'paused',
      displayedSnapshot: INITIAL_SIM_SNAPSHOT,
      cursorSnapshot: null,
      isSnapshotCursorActive: false,
      scopeFrames: [],
      includeDirs: [],
      diagnostics: [],
    };
    bridge.syncAuxiliaryState!(sampleState);
    expect(receivedStates).toHaveLength(1);
    expect(receivedStates[0].playerFiles[0].content).toBe('int x = 1;');

    bridge.sendAuxiliaryCommand!({ type: 'toggle-breakpoint', filePath: 'src/main.c', line: 2 });
    expect(receivedCommands).toEqual([
      { type: 'toggle-breakpoint', filePath: 'src/main.c', line: 2 },
    ]);

    const closed = await bridge.closeAuxiliaryWindow!(open1.windowId);
    expect(closed).toBe(true);
    expect(closedEvents).toEqual([
      {
        windowId: open1.windowId,
        resourceKey: 'file:src/main.c',
        target: { kind: 'file', path: 'src/main.c' },
      },
    ]);

    unsubClosed?.();
    unsubReq?.();
    unsubState?.();
    unsubCmd?.();
  });

  it('skips show() and focus() when reusing an auxiliary window in headless mode', () => {
    const fakes: Array<ReturnType<typeof createFakeWindow>> = [];
    const manager = new AuxiliaryWindowManager({
      headless: true,
      createWindow: () => {
        const fake = createFakeWindow();
        fakes.push(fake);
        return fake.win;
      },
    });

    const first = manager.openAuxiliaryWindow({ kind: 'file', path: 'src/main.c' });
    expect(first.reused).toBe(false);

    const dup = manager.openAuxiliaryWindow({ kind: 'file', path: 'src/main.c' });
    expect(dup.reused).toBe(true);
    expect(dup.windowId).toBe(first.windowId);
    expect(fakes[0].win.show).not.toHaveBeenCalled();
    expect(fakes[0].win.focus).not.toHaveBeenCalled();
  });
});
